# 📝 Bob Todo App

A full-stack todo application built with **Python Flask** (backend) and **Vanilla JavaScript** (frontend), created as part of the IBM Bob AI Assistant lab series.

---

## 🚀 Features

- ✅ Create todos with a title and optional description
- ✅ Mark todos as complete / undo completion
- ✅ Delete todos with confirmation
- ✅ Todos persist in a SQLite database
- ✅ Responsive design — works on mobile and desktop
- ✅ Loading, empty, and error states
- ✅ XSS-safe rendering
- ✅ 39 unit tests with 95% code coverage

---

## 🏗️ Project Structure

```
bob-todo-app/
├── backend/
│   ├── app.py           # Flask REST API (6 endpoints)
│   ├── models.py        # SQLAlchemy Todo model
│   ├── database.py      # Database initialisation
│   ├── requirements.txt # Python dependencies
│   └── test_app.py      # Unit tests (pytest, 95% coverage)
├── frontend/
│   ├── index.html       # App shell — form, list, states
│   ├── styles.css       # Responsive CSS
│   └── app.js           # Fetch API + DOM logic (literate coding)
├── .gitignore
└── README.md
```

---

## 🛠️ Technology Stack

| Layer     | Technology              | Version |
|-----------|-------------------------|---------|
| Backend   | Python Flask            | 3.0.0   |
| ORM       | Flask-SQLAlchemy        | 3.1.1   |
| Database  | SQLite                  | built-in|
| CORS      | Flask-CORS              | 4.0.0   |
| Frontend  | Vanilla JavaScript (ES2020) | —   |
| Styling   | Plain CSS               | —       |
| Testing   | pytest + pytest-cov     | 8.1.1   |

---

## 📡 API Endpoints

| Method | Endpoint              | Description              | Status |
|--------|-----------------------|--------------------------|--------|
| GET    | `/api/todos`          | List all todos           | 200    |
| GET    | `/api/todos/<id>`     | Get a single todo        | 200    |
| POST   | `/api/todos`          | Create a new todo        | 201    |
| PUT    | `/api/todos/<id>`     | Update a todo            | 200    |
| DELETE | `/api/todos/<id>`     | Delete a todo            | 200    |
| GET    | `/api/health`         | Health check             | 200    |

---

## ⚙️ Getting Started

### Prerequisites

- Python 3.8+
- A modern web browser

### 1. Set up the backend

```bash
# Navigate to the backend directory
cd backend

# Create and activate a virtual environment
python3 -m venv venv
source venv/bin/activate        # macOS / Linux
# venv\Scripts\activate         # Windows

# Install dependencies
pip install -r requirements.txt

# Start the Flask server
python3 app.py
```

The API will be available at `http://localhost:5000`.

### 2. Open the frontend

Open `frontend/index.html` directly in your browser:

```bash
# macOS
open frontend/index.html

# Linux
xdg-open frontend/index.html
```

Or use a local static server:

```bash
cd frontend
python3 -m http.server 8080
# then open http://localhost:8080
```

---

## 🧪 Running Tests

```bash
cd backend
source venv/bin/activate
pytest test_app.py -v --cov=app --cov=models --cov=database --cov-report=term-missing
```

Expected output:

```
39 passed in ~0.6s

Name          Stmts   Miss  Cover
---------------------------------
app.py           67      3    96%
database.py       8      0   100%
models.py        13      1    92%
---------------------------------
TOTAL            88      4    95%
```

---

## 🗄️ Database Schema

**Table: `todos`**

| Column       | Type         | Constraints                  |
|--------------|--------------|------------------------------|
| `id`         | INTEGER      | PRIMARY KEY AUTOINCREMENT    |
| `title`      | VARCHAR(200) | NOT NULL                     |
| `description`| TEXT         | NULLABLE                     |
| `completed`  | BOOLEAN      | NOT NULL, DEFAULT FALSE      |
| `created_at` | DATETIME     | NOT NULL, DEFAULT utcnow     |

The SQLite database file (`todos.db`) is created automatically on first run and is excluded from version control via `.gitignore`.

---

## 🔒 Security Notes

- All user input is sanitised with `escapeHtml()` before DOM insertion (XSS prevention)
- CORS is enabled for local development — restrict origins in production
- Input validation on both client (HTML `required`) and server (400 if title missing)

---

## 📚 Learning Resources

- [Flask Documentation](https://flask.palletsprojects.com/)
- [JavaScript Fetch API — MDN](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API)
- [SQLAlchemy Documentation](https://docs.sqlalchemy.org/)
- [pytest Documentation](https://docs.pytest.org/)

---

## 🤖 Built with Bob

This project was created using [IBM Bob](https://www.ibm.com/products/watsonx-code-assistant) AI Assistant as part of Lab 1 of the Bob Intro Labs series.

---

*Made with ❤️ using Bob AI Assistant*