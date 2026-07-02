# EventHub Pakistan 🎪

> A full-stack event registration platform built with **Django REST Framework** + **Vanilla HTML/CSS/JS**

![Python](https://img.shields.io/badge/Python-3.10+-blue?logo=python&logoColor=white)
![Django](https://img.shields.io/badge/Django-4.2-green?logo=django&logoColor=white)
![DRF](https://img.shields.io/badge/Django%20REST%20Framework-3.15-red)
![License](https://img.shields.io/badge/License-MIT-yellow)

---

## Features

### For Attendees
- Browse events by category, city, status, or keyword
- Filter for free events and online-only sessions
- Register for any open event and get an instant ticket number
- View and manage all registrations from a personal dashboard
- Cancel any registration before the event starts

### For Organizers
- Create and publish events with full details (capacity, pricing, schedule)
- Real-time seat tracking with fill percentage
- Mark events as featured for homepage visibility
- Manage everything via Django Admin panel

### Technical Highlights
- Token-based authentication (no sessions, fully REST)
- Persistent login across page reloads (localStorage)
- Responsive design — works on mobile, tablet, and desktop
- Password confirm validation, show/hide password toggle
- Proper error handling and toast notification system
- Clean admin interface with custom branding

---

## Tech Stack

| Layer        | Technology                          |
|---|---|
| Backend      | Django 4.2 + Django REST Framework  |
| Database     | SQLite (dev) — swap to PostgreSQL   |
| Auth         | DRF Token Authentication            |
| Frontend     | Vanilla HTML5, CSS3, JavaScript ES6 |
| Fonts        | Plus Jakarta Sans + JetBrains Mono  |
| No build tools required              ||

---

## Project Structure

```
eventhub/
├── events/                     # Django app — core logic
│   ├── models.py               # Event, Registration, Category models
│   ├── serializers.py          # DRF serializers with validation
│   ├── views.py                # ViewSets + Auth endpoints
│   ├── admin.py                # Configured admin panel
│   └── urls.py                 # All API routes
├── eventhub/                   # Project config
│   ├── settings.py
│   └── urls.py                 # Serves frontend at /
├── frontend/                   # Static frontend
│   ├── index.html              # Single-page app shell
│   ├── css/main.css            # Full design system (~750 lines)
│   └── js/app.js               # Application logic (~550 lines)
├── db.sqlite3                  # Pre-seeded database
├── requirements.txt
└── README.md
```

---

## Quick Start

```bash
# 1. Clone / extract the project
cd eventhub

# 2. Install dependencies
pip install -r requirements.txt

# 3. Run database migrations
python manage.py migrate

# 4. Start the server
python manage.py runserver

# 5. Open in browser
#    http://127.0.0.1:8000/
```

The Django server serves both the API and the frontend — no separate process needed.

---

## Demo Accounts

| Username     | Password   | Role            |
|---|---|---|
| `zeeshan`    | `pass1234` | Regular user    |
| `sarah_k`    | `pass1234` | Event organizer |
| `ali_org`    | `pass1234` | Event organizer |
| `admin`      | `admin123` | Admin panel     |

**Admin panel:** `http://127.0.0.1:8000/admin/`

---

## API Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/events/` | No | List events (supports filters) |
| `GET` | `/api/events/{slug}/` | No | Event detail |
| `POST` | `/api/events/` | Yes | Create event |
| `POST` | `/api/events/{slug}/register/` | Yes | Register for event |
| `GET` | `/api/events/{slug}/check_registration/` | Yes | Check if registered |
| `GET` | `/api/events/my_events/` | Yes | Events you organized |
| `GET` | `/api/registrations/` | Yes | Your registrations |
| `POST` | `/api/registrations/{id}/cancel/` | Yes | Cancel registration |
| `GET` | `/api/categories/` | No | All categories |
| `GET` | `/api/stats/` | No | Platform statistics |
| `POST` | `/api/auth/register/` | No | Create account |
| `POST` | `/api/auth/login/` | No | Login → token |
| `POST` | `/api/auth/logout/` | Yes | Logout |
| `GET` | `/api/auth/profile/` | Yes | Profile + registrations |
| `PATCH` | `/api/auth/profile/` | Yes | Update profile |

### Query Parameters (Events)
```
?search=AI           # Full-text search
?category=technology # Filter by category slug
?status=upcoming     # upcoming | ongoing | completed | cancelled
?is_free=true        # Free events only
?is_online=true      # Online events only
?featured=true       # Featured events only
?ordering=start_datetime   # Sort field (prefix - for descending)
```

### Authentication
```http
Authorization: Token <your-token-here>
```

---

## Seeded Data

The database comes pre-seeded with:
- **8 events** across 6 categories (AI Summit, Startup Pitch Night, Bootcamp, FinTech Forum, etc.)
- **6 categories** (Technology, Business, Health, Arts, Education, Startup)
- **4 users** with realistic Pakistani profiles
- **2 existing registrations** so My Tickets view is populated on login

---

## Environment & Deployment

For production, update `settings.py`:

```python
DEBUG = False
SECRET_KEY = 'your-secure-secret-key-here'
ALLOWED_HOSTS = ['yourdomain.com']

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': 'eventhub_db',
        'USER': 'db_user',
        'PASSWORD': 'db_password',
        'HOST': 'localhost',
        'PORT': '5432',
    }
}
```

Also run `python manage.py collectstatic` and serve static files via Nginx or WhiteNoise.

---

## License

MIT — free to use, modify, and distribute.

---

*Built with Django REST Framework · Vanilla JS · No build tools · Pakistan 🇵🇰*
