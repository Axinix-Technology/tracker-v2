from django.core.management.base import BaseCommand
from users.models import CountryMaster, StateMaster, CityMaster, PincodeMaster


class Command(BaseCommand):
    help = "Seed Geography Masters (CountryMaster, StateMaster, CityMaster, PincodeMaster)"

    def handle(self, *args, **options):
        countries_data = [
            ("India", "IN", "IND", "+91", "INR", "₹", "🇮🇳"),
            ("United Arab Emirates", "AE", "ARE", "+971", "AED", "AED", "🇦🇪"),
            ("Singapore", "SG", "SGP", "+65", "SGD", "S$", "🇸🇬"),
            ("United States", "US", "USA", "+1", "USD", "$", "🇺🇸"),
            ("United Kingdom", "GB", "GBR", "+44", "GBP", "£", "🇬🇧"),
            ("Malaysia", "MY", "MYS", "+60", "MYR", "RM", "🇲🇾"),
        ]

        country_map = {}
        for name, code, iso3, phone_code, cur_code, cur_sym, flag in countries_data:
            country, _ = CountryMaster.objects.update_or_create(
                code=code,
                defaults={
                    "name": name,
                    "iso3": iso3,
                    "phone_code": phone_code,
                    "currency_code": cur_code,
                    "currency_symbol": cur_sym,
                    "flag_emoji": flag,
                    "status": 1,
                },
            )
            country_map[code] = country

        india = country_map["IN"]
        states_data = [
            ("01", "Jammu and Kashmir", True),
            ("02", "Himachal Pradesh", False),
            ("03", "Punjab", False),
            ("04", "Chandigarh", True),
            ("05", "Uttarakhand", False),
            ("06", "Haryana", False),
            ("07", "Delhi", True),
            ("08", "Rajasthan", False),
            ("09", "Uttar Pradesh", False),
            ("10", "Bihar", False),
            ("11", "Sikkim", False),
            ("12", "Arunachal Pradesh", False),
            ("13", "Nagaland", False),
            ("14", "Manipur", False),
            ("15", "Mizoram", False),
            ("16", "Tripura", False),
            ("17", "Meghalaya", False),
            ("18", "Assam", False),
            ("19", "West Bengal", False),
            ("20", "Jharkhand", False),
            ("21", "Odisha", False),
            ("22", "Chhattisgarh", False),
            ("23", "Madhya Pradesh", False),
            ("24", "Gujarat", False),
            ("26", "Dadra and Nagar Haveli and Daman and Diu", True),
            ("27", "Maharashtra", False),
            ("29", "Karnataka", False),
            ("30", "Goa", False),
            ("31", "Lakshadweep", True),
            ("32", "Kerala", False),
            ("33", "Tamil Nadu", False),
            ("34", "Puducherry", True),
            ("35", "Andaman and Nicobar Islands", True),
            ("36", "Telangana", False),
            ("37", "Andhra Pradesh", False),
            ("38", "Ladakh", True),
        ]

        state_map = {}
        for code, name, is_ut in states_data:
            state, _ = StateMaster.objects.update_or_create(
                country=india,
                name=name,
                defaults={
                    "code": code,
                    "is_union_territory": is_ut,
                    "status": 1,
                },
            )
            state_map[code] = state

        cities_data = [
            ("33", "Chennai", "CHN"),
            ("33", "Coimbatore", "CJB"),
            ("33", "Madurai", "IXM"),
            ("33", "Tiruppur", "TUP"),
            ("33", "Salem", "SLM"),
            ("33", "Tiruchirappalli", "TRZ"),
            ("33", "Erode", "ED"),
            ("29", "Bengaluru", "BLR"),
            ("29", "Mysuru", "MYQ"),
            ("32", "Kochi", "COK"),
            ("32", "Thiruvananthapuram", "TRV"),
            ("27", "Mumbai", "BOM"),
            ("27", "Pune", "PNQ"),
            ("07", "New Delhi", "DEL"),
            ("36", "Hyderabad", "HYD"),
        ]

        city_map = {}
        for state_code, city_name, city_code in cities_data:
            s = state_map.get(state_code)
            if s:
                c, _ = CityMaster.objects.update_or_create(
                    state=s,
                    name=city_name,
                    defaults={"code": city_code, "status": 1},
                )
                city_map[(state_code, city_name)] = c

        pincodes_data = [
            ("600001", "George Town", "33", "Chennai"),
            ("600017", "T. Nagar", "33", "Chennai"),
            ("600034", "Nungambakkam", "33", "Chennai"),
            ("600096", "Perungudi", "33", "Chennai"),
            ("641001", "Gandhipuram", "33", "Coimbatore"),
            ("641002", "R.S. Puram", "33", "Coimbatore"),
            ("641004", "Peelamedu", "33", "Coimbatore"),
            ("641035", "Saravanampatti", "33", "Coimbatore"),
            ("560001", "MG Road", "29", "Bengaluru"),
            ("560034", "Koramangala", "29", "Bengaluru"),
            ("560066", "Whitefield", "29", "Bengaluru"),
            ("400001", "Fort", "27", "Mumbai"),
            ("110001", "Connaught Place", "07", "New Delhi"),
            ("500001", "Abids", "36", "Hyderabad"),
        ]

        for pin, area, state_code, city_name in pincodes_data:
            PincodeMaster.objects.update_or_create(
                pincode=pin,
                area_name=area,
                defaults={
                    "country": india,
                    "state": state_map.get(state_code),
                    "city": city_map.get((state_code, city_name)),
                    "status": 1,
                },
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {len(country_map)} countries, {len(state_map)} states, "
                f"{len(city_map)} cities, {len(pincodes_data)} pincodes."
            )
        )
