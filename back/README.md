# Frost API

## Run on Windows

```powershell
cd C:\Users\Lenovo\Desktop\frost\Frost\back
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --reload
```

The API is available at `http://127.0.0.1:8000`. Interactive API documentation is at
`http://127.0.0.1:8000/docs`, and the health check is at `http://127.0.0.1:8000/api/health`.
