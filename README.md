# ChatWave

ChatWave is a full-stack, WhatsApp Web-inspired real-time messaging application built with **React**, **Tailwind CSS**, **Node.js**, **Express.js**, **MySQL**, **Socket.IO**, **JWT**, **bcrypt**, and **Axios**.

## Features

- **User Authentication**: Registration, login, logout, bcrypt password hashing, and JWT session persistence.
- **User Management**: View all registered users, search users by name or email, and edit your own profile Name and About status.
- **Real-Time 1-to-1 Messaging**: Instant message delivery via Socket.IO with full persistence in MySQL.
- **Message Status & History**: Loads previous conversation history, displays timestamps and day dividers, and tracks `sent` (single check) vs `read` (double blue check) status in real time.
- **Chat Interface**: Recent conversations list sorted by activity, live unread message counts, responsive mobile and desktop layout, and Light / Dark mode toggle.

## Project Structure

```text
chatwave/
├── database.sql              # MySQL schema (chatwave_db and 4 tables)
├── .env.example              # Backend environment variables template
├── README.md                 # Setup and usage instructions
├── backend/
│   ├── package.json
│   └── src/
│       ├── app.js            # Express app, CORS, routes, error handling
│       ├── server.js         # HTTP server & Socket.IO bootstrap
│       ├── config/
│       │   ├── db.js         # mysql2 connection pool
│       │   └── env.js        # Environment variable loader
│       ├── controllers/
│       │   ├── authController.js
│       │   ├── conversationController.js
│       │   └── userController.js
│       ├── middleware/
│       │   └── auth.js       # JWT authentication middleware
│       ├── routes/
│       │   ├── authRoutes.js
│       │   ├── conversationRoutes.js
│       │   └── userRoutes.js
│       └── socket/
│           └── index.js      # Authenticated Socket.IO events & presence
└── frontend/
    ├── .env.example          # Optional Vite API/Socket URL overrides
    ├── index.html
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── index.css
        ├── api/client.js     # Axios instance with JWT interceptor
        ├── socket/socket.js  # Socket.IO client helper
        ├── context/
        │   ├── AuthContext.jsx
        │   └── ThemeContext.jsx
        ├── utils/formatters.js
        └── components/
            ├── AuthPage.jsx
            ├── Avatar.jsx
            ├── ChatLayout.jsx
            ├── ChatWindow.jsx
            ├── NewChatDrawer.jsx
            ├── ProfileDrawer.jsx
            └── Sidebar.jsx
```

## XAMPP Local MySQL Setup

1. **Install & Start XAMPP**:
   - Open the **XAMPP Control Panel**.
   - Click **Start** next to **Apache** and **MySQL** (MySQL runs on port `3306` by default).

2. **Import `database.sql`**:
   - **Option A (phpMyAdmin)**:
     1. Click **Admin** next to MySQL in XAMPP (or visit `http://localhost/phpmyadmin`).
     2. Click the **Import** tab at the top.
     3. Choose `database.sql` from the `chatwave/` root folder and click **Import** / **Go**.
   - **Option B (MySQL CLI via XAMPP Shell)**:
     ```bash
     mysql -u root < database.sql
     ```

   This creates the `chatwave_db` database and the four tables: `users`, `conversations`, `conversation_members`, and `messages`.

## Environment Setup

1. Copy `.env.example` to `backend/.env`:
   ```bash
   cp .env.example backend/.env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example backend\.env`)*

2. Update `backend/.env` if your MySQL credentials differ from XAMPP defaults (`DB_USER=root`, empty `DB_PASSWORD`), and set a strong `JWT_SECRET`.

3. *(Optional)* If your backend runs on a port other than `5000`, copy `frontend/.env.example` to `frontend/.env` and update `VITE_API_URL` and `VITE_SOCKET_URL`.

## Running Locally

### 1. Start the Backend

```bash
cd backend
npm install
npm run dev
```

The backend runs on `http://localhost:5000` (health check: `GET http://localhost:5000/api/health`).

### 2. Start the Frontend

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Testing Real-Time Messaging Between Two Users

1. Open `http://localhost:5173` in a normal browser window and register **User A** (e.g., `alice@example.com`).
2. Open `http://localhost:5173` in an **Incognito / Private window** (or a second browser) and register **User B** (e.g., `bob@example.com`).
3. In User A's window, click the **New Chat** icon in the top-left toolbar, search for **User B**, and click their name.
4. Send a message from User A to User B — it appears immediately in User B's sidebar with an unread badge (`1`) and a single checkmark (`sent`) on User A's message.
5. Click the conversation in User B's window — the unread badge clears, the message history loads, and User A's checkmark turns into a double blue checkmark (`read`) in real time.

## REST API Endpoints

- `GET /api/health` — Server and MySQL connection status
- `POST /api/auth/register` — Register a new user
- `POST /api/auth/login` — Sign in and receive a JWT
- `GET /api/auth/me` — Fetch the authenticated user
- `GET /api/users?search=` — List or search registered users (excluding self)
- `PUT /api/users/profile` — Update authenticated user's `name` and `about`
- `GET /api/conversations` — List recent conversations with partner info, last message, and unread count
- `POST /api/conversations` — Create or retrieve a 1-to-1 conversation with `recipientId`
- `GET /api/conversations/:conversationId/messages` — Load message history and mark incoming messages as read
- `POST /api/conversations/:conversationId/messages` — Send a message and broadcast via Socket.IO
- `POST /api/conversations/:conversationId/read` — Mark unread incoming messages in a conversation as read
