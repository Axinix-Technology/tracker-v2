import json
import logging
import urllib.request
from django.db import transaction

logger = logging.getLogger(__name__)


def _extract_value(val):
    if isinstance(val, dict):
        return val.get("id") or val.get("_id") or val.get("value") or val.get("name")
    return val


def _is_pk(val):
    if isinstance(val, int):
        return True
    if isinstance(val, str) and val.strip().isdigit():
        return True
    return False


def ensure_geo_masters(country_name=None, state_name=None, city_name=None, country_code=None):
    """
    Resolve or auto-import CountryMaster -> StateMaster -> CityMaster rows in DB.
    Returns (country_obj, state_obj, city_obj).
    """
    from .models import CountryMaster, StateMaster, CityMaster

    country_obj = None
    state_obj = None
    city_obj = None

    c_name = str(country_name).strip() if country_name else ""
    s_name = str(state_name).strip() if state_name else ""
    ci_name = str(city_name).strip() if city_name else ""

    if c_name:
        country_obj = CountryMaster.objects.filter(name__iexact=c_name).first()
        if not country_obj and country_code:
            country_obj = CountryMaster.objects.filter(code__iexact=country_code).first()
        if not country_obj:
            iso_guess = (country_code or c_name[:2]).upper()
            # Avoid code collision
            if CountryMaster.objects.filter(code=iso_guess).exists():
                iso_guess = c_name[:3].upper()
            country_obj, _ = CountryMaster.objects.get_or_create(
                name=c_name,
                defaults={"code": iso_guess[:4], "status": 1},
            )

    if s_name:
        qs = StateMaster.objects.filter(name__iexact=s_name)
        if country_obj:
            state_obj = qs.filter(country=country_obj).first() or qs.first()
        else:
            state_obj = qs.first()
        if not state_obj:
            state_obj, _ = StateMaster.objects.get_or_create(
                country=country_obj,
                name=s_name,
                defaults={"status": 1},
            )

    if ci_name:
        qs = CityMaster.objects.filter(name__iexact=ci_name)
        if state_obj:
            city_obj = qs.filter(state=state_obj).first() or qs.first()
        else:
            city_obj = qs.first()
        if not city_obj:
            city_obj, _ = CityMaster.objects.get_or_create(
                state=state_obj,
                name=ci_name,
                defaults={"status": 1},
            )

    return country_obj, state_obj, city_obj


def lookup_and_sync_pincode(pincode):
    """
    Look up pincode in PincodeMaster; if not found, fetch from Postal Pincode API,
    auto-import CountryMaster, StateMaster, CityMaster, and PincodeMaster into DB,
    and return list of matching PincodeMaster instances.
    """
    from .models import PincodeMaster

    pin = str(pincode or "").strip()
    if not pin:
        return []

    existing = list(
        PincodeMaster.objects.select_related("country", "state", "city")
        .filter(pincode=pin, status=1)
    )
    if existing:
        return existing

    # Fetch from India Post API for 6-digit pincodes
    if len(pin) == 6 and pin.isdigit():
        try:
            url = f"https://api.postalpincode.in/pincode/{pin}"
            req = urllib.request.Request(url, headers={"User-Agent": "WorkHub-ERP/1.0"})
            with urllib.request.urlopen(req, timeout=4) as resp:
                payload = json.loads(resp.read().decode("utf-8"))

            if isinstance(payload, list) and payload and payload[0].get("Status") == "Success":
                offices = payload[0].get("PostOffice") or []
                created_rows = []
                with transaction.atomic():
                    for po in offices[:10]:
                        area_name = (po.get("Name") or "").strip() or pin
                        city_name = (po.get("District") or po.get("Division") or "").strip()
                        state_name = (po.get("State") or "").strip()
                        country_name = (po.get("Country") or "India").strip()
                        country_code = "IN" if country_name.lower() == "india" else None

                        country_obj, state_obj, city_obj = ensure_geo_masters(
                            country_name=country_name,
                            state_name=state_name,
                            city_name=city_name,
                            country_code=country_code,
                        )
                        pm, _ = PincodeMaster.objects.update_or_create(
                            pincode=pin,
                            area_name=area_name,
                            defaults={
                                "country": country_obj,
                                "state": state_obj,
                                "city": city_obj,
                                "status": 1,
                            },
                        )
                        created_rows.append(pm)
                return created_rows
        except Exception as exc:
            logger.warning("Pincode lookup failed for %s: %s", pin, exc)

    return []


def resolve_geo_foreign_keys(data):
    """
    Before saving User / Employee, resolve country, state, city into DB Foreign Key IDs
    (auto-importing via pincode lookup or master creation if string names were passed).
    """
    if not isinstance(data, dict):
        return data

    # Support nested address payload (e.g., address: { pincode, country, state, city, street })
    nested_addr = data.get("address") if isinstance(data.get("address"), dict) else {}
    pincode = (
        data.get("pincode")
        or data.get("zip")
        or data.get("postal_code")
        or nested_addr.get("pincode")
        or nested_addr.get("zip")
    )
    if pincode and not data.get("pincode"):
        data["pincode"] = str(pincode).strip()

    if not data.get("address_line") and nested_addr.get("street"):
        data["address_line"] = nested_addr.get("street")

    raw_country = _extract_value(data.get("country") or data.get("country_id") or nested_addr.get("country"))
    raw_state = _extract_value(data.get("state") or data.get("state_id") or nested_addr.get("state"))
    raw_city = _extract_value(data.get("city") or data.get("city_id") or nested_addr.get("city"))

    # If pincode is given and any geo FK is missing, sync from pincode first
    if pincode and (not raw_country or not raw_state or not raw_city):
        pin_rows = lookup_and_sync_pincode(pincode)
        if pin_rows:
            first = pin_rows[0]
            if not raw_country and first.country_id:
                data["country_id"] = first.country_id
                data.pop("country", None)
                raw_country = first.country_id
            if not raw_state and first.state_id:
                data["state_id"] = first.state_id
                data.pop("state", None)
                raw_state = first.state_id
            if not raw_city and first.city_id:
                data["city_id"] = first.city_id
                data.pop("city", None)
                raw_city = first.city_id

    # If any of country / state / city is a string name (not a numeric PK), auto-import & bind FK ID
    c_name = str(raw_country).strip() if (raw_country and not _is_pk(raw_country)) else None
    s_name = str(raw_state).strip() if (raw_state and not _is_pk(raw_state)) else None
    ci_name = str(raw_city).strip() if (raw_city and not _is_pk(raw_city)) else None

    if c_name or s_name or ci_name:
        c_obj, s_obj, ci_obj = ensure_geo_masters(
            country_name=c_name,
            state_name=s_name,
            city_name=ci_name,
        )
        if c_obj:
            data["country_id"] = c_obj.id
            data.pop("country", None)
        if s_obj:
            data["state_id"] = s_obj.id
            data.pop("state", None)
        if ci_obj:
            data["city_id"] = ci_obj.id
            data.pop("city", None)

    return data
