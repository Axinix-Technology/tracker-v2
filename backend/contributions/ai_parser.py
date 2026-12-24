import re
from django.utils import timezone
from contributions.models import ContributionCategory

class WorkStatusAIParser:
    """
    Deterministic Work Status Parser (local heuristic engine).
    External third-party LLM providers are disabled until Workhub's in-house model ships.
    Extracts individual activity items from raw, unstructured work updates,
    maps them to Project vs Company scopes, classifies Primary & Secondary Categories,
    and evaluates the 6 Quality Factors with rationale.
    """

    KEYWORD_CATEGORY_MAPPING = [
        (r"\b(architect|architecture|subsystem|populate_core|kernel|engine)\b", "Reusable System Architecture", "Company Contribution", 12.0),
        (r"\b(ci/cd|pipeline|docker|aws|cloud|deploy|server|hosting|godaddy|cloudflare|s3|instance)\b", "DevOps & CI/CD Infrastructure", "Company Contribution", 10.0),
        (r"\b(client acquisition|acquired an order|converted prospect|sales proposal|contract)\b", "Client Acquisition", "Company Contribution", 12.0),
        (r"\b(prospect|business development|lead generation|demo to prospect)\b", "Business Development", "Company Contribution", 10.0),
        (r"\b(bug|fix|fixed|defect|error 500|patch|crash)\b", "Bug Fixing", "Project Contribution", 8.0),
        (r"\b(testing|test cases|qa|regression|verification|verified)\b", "Quality Assurance", "Project Contribution", 7.0),
        (r"\b(api|apis|developed|built|implemented|coding|backend|frontend|react|django|controller)\b", "Development", "Project Contribution", 10.0),
        (r"\b(brs|documentation|knowledge base|docs|guide|manual|specs)\b", "Documentation", "Company Contribution", 6.0),
        (r"\b(training|trained|mentor|guided|guidance|knowledge transfer)\b", "Mentoring & Knowledge Sharing", "Company Contribution", 5.0),
        (r"\b(barcode|barcoding|prn|label printer|catalog|product entry|inward)\b", "Data Preparation & Product Catalog Management", "Project Contribution", 5.0),
    ]

    @classmethod
    def parse_raw_text(cls, raw_text: str, default_member=None, target_date=None, tenant=None):
        if not raw_text or not raw_text.strip():
            return []

        from control_plane.licensing import require_ai_access
        if tenant is None:
            from populate_core.response.exceptions import AuthorizationError
            raise AuthorizationError(
                "AI parsing requires an active, AI-entitled tenant context.",
                code="AI_NOT_ENABLED",
                status_code=403,
            )
        require_ai_access(tenant, feature_key="ai_parser")

        # External third-party LLM providers (OpenAI / OpenRouter / Bedrock) are disabled.
        # Uses deterministic local heuristic parsing until Workhub's in-house model ships.
        return cls._parse_with_heuristics(raw_text, default_member, target_date)

    @classmethod
    def _parse_with_heuristics(cls, raw_text: str, default_member=None, target_date=None):
        date_str = target_date or timezone.now().date().isoformat()
        lines = [line.strip() for line in raw_text.strip().splitlines() if line.strip()]

        current_project = "Axinix Technologies"
        extracted_activities = []

        skip_patterns = [
            r"^@all",
            r"^today['’]?s work status",
            r"^work status",
            r"^daily update",
            r"^hi all",
            r"^hello",
        ]

        for line in lines:
            line_lower = line.lower()
            if any(re.match(p, line_lower) for p in skip_patterns):
                continue

            is_header = False
            clean_candidate = re.sub(r"^[#*\-\s]+", "", line).strip()
            if len(clean_candidate) < 40 and not re.match(r"^\d+[\.\)]", line) and not line.endswith("."):
                if any(k in clean_candidate.lower() for k in ["axinix", "tea shop", "clothing", "client", "project", "technologies", "ar.i.s", "skg", "prospect"]):
                    current_project = clean_candidate
                    is_header = True

            if is_header:
                continue

            clean_activity = re.sub(r"^\d+[\.\)]\s*", "", line).strip()
            clean_activity = re.sub(r"^[\-\*•]\s*", "", clean_activity).strip()

            if len(clean_activity) < 5:
                continue

            scope, category_name, base_points = cls._classify_activity(clean_activity, current_project)
            factors = cls._evaluate_factors(clean_activity)
            days = cls._estimate_days(clean_activity)

            factor_sum = (
                (20.0 if factors["effort"] else 0.0) +
                (15.0 if factors["complexity"] else 0.0) +
                (25.0 if factors["deliverable"] else 0.0) +
                (20.0 if factors["quality"] else 0.0) +
                (10.0 if factors["evidence"] else 0.0) +
                (10.0 if factors["outcome"] else 0.0)
            )
            final_points = round((days * base_points) * (factor_sum / 100.0), 2)

            delivery_status = "completed" if factors["deliverable"] else "in_progress"
            if any(w in clean_activity.lower() for w in ["on hold", "paused"]):
                delivery_status = "on_hold"
            elif any(w in clean_activity.lower() for w in ["blocked", "waiting"]):
                delivery_status = "stalled"

            extracted_activities.append({
                "activity": clean_activity,
                "project_name": current_project,
                "scope": scope,
                "category_name": category_name,
                "worked_days": days,
                "base_points": base_points,
                "factor_effort": factors["effort"],
                "factor_complexity": factors["complexity"],
                "factor_deliverable": factors["deliverable"],
                "factor_quality": factors["quality"],
                "factor_evidence": factors["evidence"],
                "factor_outcome": factors["outcome"],
                "factor_percentage": factor_sum,
                "final_points": final_points,
                "delivery_status": delivery_status,
                "ai_reasoning": factors["reasoning"],
                "date": date_str,
            })

        return extracted_activities

    @classmethod
    def _classify_activity(cls, text: str, project_name: str):
        text_lower = text.lower()
        project_lower = project_name.lower()

        is_company = any(c in project_lower for c in ["axinix", "internal", "ar.i.s", "company"])

        matched_cat = None
        matched_scope = "Company Contribution" if is_company else "Project Contribution"
        base_points = 10.0

        for pattern, cat, scp, pts in cls.KEYWORD_CATEGORY_MAPPING:
            if re.search(pattern, text_lower):
                matched_cat = cat
                matched_scope = scp if is_company else "Project Contribution"
                base_points = pts
                break

        if not matched_cat:
            matched_cat = "Development" if not is_company else "Internal Process Improvement"
            base_points = 10.0 if not is_company else 7.0

        db_cat = ContributionCategory.objects.filter(name__iexact=matched_cat).first()
        if db_cat:
            matched_cat = db_cat.name
            base_points = db_cat.base_points
            matched_scope = db_cat.scope

        return matched_scope, matched_cat, base_points

    @classmethod
    def _evaluate_factors(cls, text: str):
        text_lower = text.lower()
        effort = True
        complexity = True
        if any(w in text_lower for w in ["trivial", "simple rename", "minor typo", "comment update"]):
            complexity = False

        deliverable = True
        reasoning = "Milestone output delivered or verified."
        if any(w in text_lower for w in ["in progress", "started", "started auditing", "under review", "on hold", "planning", "wip", "ongoing"]):
            deliverable = False
            reasoning = "Activity is currently in progress or under review; deliverable completion factor is pending."

        quality = True
        evidence = True
        outcome = True

        return {
            "effort": effort,
            "complexity": complexity,
            "deliverable": deliverable,
            "quality": quality,
            "evidence": evidence,
            "outcome": outcome,
            "reasoning": reasoning,
        }

    @classmethod
    def _estimate_days(cls, text: str):
        text_lower = text.lower()
        match = re.search(r"(\d+(\.\d+)?)\s*(working\s*)?days?", text_lower)
        if match:
            try:
                return float(match.group(1))
            except (ValueError, TypeError):
                pass
        return 1.0
