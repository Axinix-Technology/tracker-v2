---
name: backend-python-env
description: Defines the active Python virtual environment (.venv) and exact interpreter path for the Django backend. Use this whenever executing Python scripts, manage.py commands, tests, or database operations.
---

# Backend Python Environment & Virtualenv Guide

## Virtual Environment Location & Executable
The backend uses a dedicated Windows Python virtual environment (`.venv`) located inside `backend/.venv`.

- **Python Virtualenv Root**: `d:\Axinix Projects\tracker-v2\backend\.venv`
- **Exact Python Executable**: `d:\Axinix Projects\tracker-v2\backend\.venv\Scripts\python.exe`
- **Django Manage.py Path**: `d:\Axinix Projects\tracker-v2\backend\manage.py`
- **Working Directory (Cwd)**: `d:\Axinix Projects\tracker-v2\backend`

---

## Command Execution Syntax (PowerShell)

Always invoke the virtual environment python using quotes and the call operator `&`:

```powershell
# Django Management Commands
& "d:\Axinix Projects\tracker-v2\backend\.venv\Scripts\python.exe" manage.py <command>

# Django Shell Command Execution
& "d:\Axinix Projects\tracker-v2\backend\.venv\Scripts\python.exe" manage.py shell -c "<python_code>"

# Running Migrations
& "d:\Axinix Projects\tracker-v2\backend\.venv\Scripts\python.exe" manage.py migrate

# Pip package operations inside virtualenv
& "d:\Axinix Projects\tracker-v2\backend\.venv\Scripts\python.exe" -m pip <pip_command>
```

## Action-Oriented Interaction Principle

**The user is not an unknown person. Treat the user as your primary source of context, not as someone whose intent must always be discovered through files or searches.**

Before starting any analysis or execution, identify whether essential information is missing or clarification is required.

### Mandatory Behaviour

1. **Ask Before Assuming:** When you need additional information to understand the requirement, ask the user direct, relevant questions before proceeding.
2. **Prioritize Conversation:** Use the information already provided in the conversation before guessing or launching unnecessary broad searches.
