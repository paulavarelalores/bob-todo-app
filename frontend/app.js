/**
 * Todo Application - Frontend JavaScript
 * ========================================
 *
 * WHAT THIS FILE DOES
 * -------------------
 * This file is the "brain" of the frontend. It connects the HTML page
 * (what the user sees) to the Flask backend (where data is stored).
 *
 * Every time a user adds, completes, or deletes a todo, this file:
 *   1. Sends an HTTP request to the Flask API
 *   2. Waits for the response
 *   3. Updates the page to reflect the new data
 *
 * KEY CONCEPTS EXPLAINED IN THIS FILE
 * ------------------------------------
 * - The Fetch API       : how JavaScript talks to a backend server
 * - async / await       : how we handle operations that take time
 * - try / catch / finally : how we handle errors gracefully
 * - DOM manipulation    : how we update what the user sees
 * - Event listeners     : how we respond to user actions
 * - XSS prevention      : how we keep the app secure
 */


// ============================================================================
// SECTION 1: CONFIGURATION
// ============================================================================

/**
 * API_URL — Where is our backend?
 * --------------------------------
 * This constant stores the base URL of our Flask REST API.
 *
 * WHY A CONSTANT?
 * Using a named constant instead of typing the URL directly in every function
 * means we only need to change it in one place if the server address changes.
 *
 * IN PRODUCTION:
 * You would read this from an environment variable or a config file so that
 * the same code works in development (localhost) and production (real server).
 */
const API_URL = 'http://localhost:5000/api/todos';

/**
 * appState — A single source of truth
 * -------------------------------------
 * This object holds the current state of the application in memory.
 *
 * WHY KEEP STATE?
 * Without state, every function would need to re-read the DOM to find out
 * what's happening. By keeping a central state object, we have one place
 * to look for the current list of todos, whether we're loading, and any
 * error that occurred.
 *
 * PROPERTIES:
 *   todos     — the array of todo objects fetched from the API
 *   isLoading — true while an API request is in flight
 *   error     — stores the last error message, or null if no error
 */
let appState = {
    todos: [],
    isLoading: false,
    error: null
};


// ============================================================================
// SECTION 2: INITIALIZATION
// ============================================================================

/**
 * DOMContentLoaded — Start the app safely
 * -----------------------------------------
 * We wrap our startup code in this event listener to make sure the HTML
 * has fully loaded before we try to find and manipulate elements on the page.
 *
 * WHY IS THIS NECESSARY?
 * Browsers parse HTML top-to-bottom. If our <script> tag were in the <head>,
 * JavaScript would run before the <body> elements exist, causing errors like
 * "Cannot read properties of null". Waiting for DOMContentLoaded guarantees
 * every element is available.
 *
 * WHAT HAPPENS AT STARTUP:
 *   1. setupEventListeners() — attach click/submit handlers to buttons & form
 *   2. fetchTodos()          — load existing todos from the backend
 */
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 Todo App initialized');

    setupEventListeners();
    fetchTodos();
});


// ============================================================================
// SECTION 3: EVENT LISTENERS
// ============================================================================

/**
 * setupEventListeners() — Wire up user interactions
 * ---------------------------------------------------
 * PURPOSE:
 * This function attaches JavaScript handlers to HTML elements so the app
 * can respond when the user does something (e.g. submits the form).
 *
 * WHY CENTRALISE EVENT LISTENERS?
 * Putting all event listener setup in one function makes the code easier
 * to read and debug. You can see at a glance every user interaction the
 * app responds to.
 *
 * HOW EVENT LISTENERS WORK:
 * element.addEventListener(eventType, handlerFunction)
 *   - eventType   : a string like 'submit', 'click', 'keydown'
 *   - handler     : a function that runs when the event fires
 *   - event object: the handler receives an event object with details
 *                   about what happened (e.g. which key was pressed)
 */
function setupEventListeners() {
    const form = document.getElementById('todo-form');

    /**
     * Form 'submit' event
     * --------------------
     * Fires when the user clicks "Add Todo" or presses Enter in the form.
     *
     * WHY event.preventDefault()?
     * By default, submitting an HTML form causes the browser to reload the
     * page (or navigate to a new URL). We call preventDefault() to stop
     * that default behaviour and handle the submission ourselves with
     * JavaScript — this is what makes it a "Single Page Application" (SPA).
     *
     * WHY async?
     * The handler is marked async because it calls createTodo(), which
     * uses await internally. An async function always returns a Promise,
     * which is fine here — the browser just ignores the returned Promise.
     */
    form.addEventListener('submit', async (event) => {
        // Stop the browser from reloading the page
        event.preventDefault();

        // Read the current values from the form inputs
        const title = document.getElementById('todo-title').value.trim();
        const description = document.getElementById('todo-description').value.trim();

        // Client-side validation: don't send an empty title to the server
        if (!title) {
            showError('Please enter a todo title');
            return; // exit early — do nothing more
        }

        // All good — create the todo via the API
        await createTodo(title, description);
    });
}


// ============================================================================
// SECTION 4: API FUNCTIONS
// ============================================================================
//
// HOW THE FETCH API WORKS
// -----------------------
// The browser's built-in fetch() function lets JavaScript send HTTP requests
// to a server and receive responses — just like a browser loading a web page,
// but done programmatically in the background.
//
// fetch() returns a PROMISE. A Promise represents a value that isn't available
// yet but will be in the future (once the network request completes).
//
// WHY async / await?
// Before async/await, you had to chain .then() callbacks, which became hard
// to read ("callback hell"). async/await is syntactic sugar that lets you
// write asynchronous code that LOOKS synchronous:
//
//   // Old way (Promise chains):
//   fetch(url)
//     .then(response => response.json())
//     .then(data => displayTodos(data))
//     .catch(error => showError(error));
//
//   // New way (async/await — same behaviour, easier to read):
//   const response = await fetch(url);
//   const data = await response.json();
//   displayTodos(data);
//
// The 'await' keyword pauses execution of the current async function until
// the Promise resolves, then returns the resolved value. Other code on the
// page continues running normally — the browser is never "frozen".
//
// HOW ERROR HANDLING WORKS (try / catch / finally)
// -------------------------------------------------
// Network requests can fail for many reasons:
//   - The backend server isn't running
//   - The server returned a 4xx or 5xx status code
//   - The JSON response couldn't be parsed
//   - The user's internet connection dropped
//
// We use try/catch/finally to handle all of these gracefully:
//
//   try     { code that might fail }
//   catch   { runs if anything in try throws an error }
//   finally { ALWAYS runs, whether try succeeded or failed }
//
// ============================================================================

/**
 * fetchTodos() — Load all todos from the backend
 * ------------------------------------------------
 * PURPOSE:
 * Makes a GET request to /api/todos and renders the results on the page.
 * Called once on startup and again after every create/update/delete to
 * keep the UI in sync with the database.
 *
 * HTTP METHOD: GET
 * A GET request asks the server to send data. It does not change anything
 * on the server. This is the simplest type of request — no body needed.
 *
 * FLOW:
 *   1. Show loading spinner
 *   2. Send GET /api/todos
 *   3. Parse the JSON array of todos
 *   4. Update appState and render the list
 *   5. Hide loading spinner (always, even on error)
 *
 * @returns {Promise<void>} — async functions always return a Promise
 */
async function fetchTodos() {
    try {
        // Step 1: Tell the UI we're loading
        setLoadingState(true);

        /**
         * Step 2: Send the HTTP GET request
         *
         * fetch(url) sends a GET request to the given URL.
         * 'await' pauses here until the server responds.
         * The result is a Response object — it contains the status code
         * and methods to read the body, but NOT the body data yet.
         */
        const response = await fetch(API_URL);

        /**
         * Step 3: Check the HTTP status code
         *
         * response.ok is true for status codes 200–299 (success).
         * It is false for 4xx (client errors) and 5xx (server errors).
         *
         * IMPORTANT: fetch() does NOT throw an error for 4xx/5xx responses —
         * it only throws for network failures (e.g. no internet). So we must
         * check response.ok ourselves and throw manually if needed.
         */
        if (!response.ok) {
            throw new Error(`Server error: ${response.status} ${response.statusText}`);
        }

        /**
         * Step 4: Parse the response body as JSON
         *
         * response.json() reads the response body and parses it from a
         * JSON string into a JavaScript array/object. This is also async
         * (the body streams in), so we await it too.
         *
         * Result: an array of todo objects like:
         * [{ id: 1, title: "Buy milk", completed: false, ... }, ...]
         */
        const todos = await response.json();

        // Step 5: Update our in-memory state
        appState.todos = todos;
        appState.error = null;

        // Step 6: Re-render the todo list in the DOM
        displayTodos(todos);

        console.log(`✅ Loaded ${todos.length} todos`);

    } catch (error) {
        /**
         * CATCH BLOCK — something went wrong
         *
         * This runs if:
         *   - fetch() threw (network failure, e.g. backend not running)
         *   - We threw manually because response.ok was false
         *   - response.json() threw (malformed JSON)
         *
         * We store the error in state and show a user-friendly message.
         * We do NOT re-throw — we handle it here so the app doesn't crash.
         */
        console.error('❌ Error fetching todos:', error);
        appState.error = error.message;
        showErrorState('Failed to load todos. Please check if the backend is running.');

    } finally {
        /**
         * FINALLY BLOCK — always runs
         *
         * Whether the try block succeeded or the catch block ran,
         * we always want to hide the loading spinner. The finally block
         * guarantees this cleanup happens no matter what.
         */
        setLoadingState(false);
    }
}


/**
 * createTodo(title, description) — Add a new todo
 * -------------------------------------------------
 * PURPOSE:
 * Makes a POST request to /api/todos with the new todo's data,
 * then refreshes the list so the new item appears immediately.
 *
 * HTTP METHOD: POST
 * A POST request sends data TO the server to create a new resource.
 * Unlike GET, POST has a "body" — a payload of data we're sending.
 *
 * HOW WE SEND JSON DATA:
 * We must tell the server two things:
 *   1. Content-Type: application/json  — "I'm sending JSON"
 *   2. body: JSON.stringify({...})     — the actual JSON string
 *
 * JSON.stringify() converts a JavaScript object into a JSON string:
 *   { title: "Buy milk" }  →  '{"title":"Buy milk"}'
 *
 * @param {string} title       - The todo title (required)
 * @param {string} description - The todo description (optional)
 * @returns {Promise<void>}
 */
async function createTodo(title, description) {
    try {
        /**
         * fetch() with options
         *
         * When we need anything other than a simple GET, we pass a second
         * argument to fetch() — an options object:
         *
         *   method  : the HTTP verb (GET, POST, PUT, DELETE)
         *   headers : metadata about the request
         *   body    : the request payload (only for POST/PUT)
         */
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                // Tell the server we're sending JSON so it knows how to parse it
                'Content-Type': 'application/json',
            },
            // Convert our JS object to a JSON string for the request body
            body: JSON.stringify({
                title: title,
                description: description
            })
        });

        if (!response.ok) {
            throw new Error(`Failed to create todo: ${response.status}`);
        }

        // Parse the newly created todo returned by the server (HTTP 201 Created)
        const newTodo = await response.json();
        console.log('✅ Todo created:', newTodo);

        // Clear the form inputs so the user can quickly add another todo
        clearForm();

        // Refresh the full list — this keeps the UI in sync with the database
        await fetchTodos();

    } catch (error) {
        console.error('❌ Error creating todo:', error);
        // Show a transient alert — the form stays open so the user can retry
        showError('Failed to create todo. Please try again.');
    }
}


/**
 * toggleTodo(todoId, completed) — Mark a todo complete or undo it
 * ----------------------------------------------------------------
 * PURPOSE:
 * Makes a PUT request to /api/todos/<id> to flip the completed flag.
 * The "Complete" button becomes "Undo" once a todo is done.
 *
 * HTTP METHOD: PUT
 * A PUT request updates an existing resource on the server.
 * We send only the field(s) we want to change — the backend handles
 * partial updates (it only overwrites fields that are present in the body).
 *
 * WHY PASS 'completed' AS A PARAMETER?
 * The button's current state is stored in its data-completed attribute.
 * We pass the CURRENT value in and flip it (!completed) when sending to
 * the server. This avoids reading the DOM inside this function, keeping
 * it focused on a single responsibility.
 *
 * @param {number}  todoId    - The database ID of the todo to update
 * @param {boolean} completed - The CURRENT completion status (we flip it)
 * @returns {Promise<void>}
 */
async function toggleTodo(todoId, completed) {
    try {
        const response = await fetch(`${API_URL}/${todoId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                // The ! operator flips the boolean:
                //   false → true  (mark as complete)
                //   true  → false (undo completion)
                completed: !completed
            })
        });

        if (!response.ok) {
            throw new Error(`Failed to update todo: ${response.status}`);
        }

        console.log(`✅ Todo ${todoId} toggled to completed=${!completed}`);

        // Refresh the list so the strikethrough / button label updates
        await fetchTodos();

    } catch (error) {
        console.error('❌ Error toggling todo:', error);
        showError('Failed to update todo. Please try again.');
    }
}


/**
 * deleteTodo(todoId) — Remove a todo permanently
 * ------------------------------------------------
 * PURPOSE:
 * Makes a DELETE request to /api/todos/<id> to remove the todo from
 * the database, then refreshes the list.
 *
 * HTTP METHOD: DELETE
 * A DELETE request tells the server to remove the specified resource.
 * No body is needed — the ID in the URL is enough to identify what to delete.
 *
 * USER CONFIRMATION:
 * We show a browser confirm() dialog before sending the request.
 * This is a simple safeguard against accidental deletions.
 * In a polished app you'd replace this with a custom modal dialog,
 * but confirm() works well for learning purposes.
 *
 * TEMPLATE LITERALS:
 * The URL `${API_URL}/${todoId}` uses a template literal (backtick string).
 * The ${...} syntax embeds a JavaScript expression inside the string:
 *   API_URL = 'http://localhost:5000/api/todos'
 *   todoId  = 3
 *   result  = 'http://localhost:5000/api/todos/3'
 *
 * @param {number} todoId - The database ID of the todo to delete
 * @returns {Promise<void>}
 */
async function deleteTodo(todoId) {
    // Ask the user to confirm before making an irreversible change
    if (!confirm('Are you sure you want to delete this todo?')) {
        return; // User clicked Cancel — do nothing
    }

    try {
        const response = await fetch(`${API_URL}/${todoId}`, {
            method: 'DELETE'
            // No headers or body needed for DELETE
        });

        if (!response.ok) {
            throw new Error(`Failed to delete todo: ${response.status}`);
        }

        console.log(`✅ Todo ${todoId} deleted`);

        // Refresh the list — the deleted item will no longer appear
        await fetchTodos();

    } catch (error) {
        console.error('❌ Error deleting todo:', error);
        showError('Failed to delete todo. Please try again.');
    }
}


// ============================================================================
// SECTION 5: UI / DOM FUNCTIONS
// ============================================================================
//
// These functions update what the user sees on the page.
// They do NOT make API calls — they only read from appState or their
// parameters and write to the DOM.
//
// WHAT IS THE DOM?
// The DOM (Document Object Model) is the browser's in-memory representation
// of the HTML page. JavaScript can read and modify it to change what the
// user sees without reloading the page.
//
// Common DOM operations used here:
//   document.getElementById('id')   — find an element by its id attribute
//   element.innerHTML = '<p>...</p>' — replace an element's HTML content
//   element.textContent = 'text'    — set plain text (safer than innerHTML)
//   element.style.display = 'none'  — hide an element
//   element.style.display = 'block' — show an element
// ============================================================================

/**
 * displayTodos(todos) — Render the todo list in the DOM
 * ------------------------------------------------------
 * PURPOSE:
 * Takes the array of todos from the API and turns them into HTML elements
 * that the user can see and interact with.
 *
 * APPROACH — innerHTML with map():
 * Instead of creating DOM elements one by one with createElement(), we:
 *   1. Use Array.map() to convert each todo object into an HTML string
 *   2. Join all the strings into one big HTML string
 *   3. Set todosList.innerHTML to that string in one operation
 *
 * This is simpler to read and fast enough for a small list.
 * For very large lists (thousands of items), a virtual DOM library
 * like React would be more efficient.
 *
 * EVENT DELEGATION:
 * After setting innerHTML, the new buttons don't have event listeners yet.
 * We use querySelectorAll() to find all the new buttons and attach
 * listeners to each one. The data-id and data-completed attributes on
 * each button carry the context the handler needs.
 *
 * @param {Array<Object>} todos - Array of todo objects from the API
 */
function displayTodos(todos) {
    const todosList  = document.getElementById('todos-list');
    const emptyState = document.getElementById('empty-state');
    const todoCount  = document.getElementById('todo-count');

    // Update the count badge (e.g. "3 todos" or "1 todo")
    const count = todos.length;
    todoCount.textContent = `${count} ${count === 1 ? 'todo' : 'todos'}`;

    // If there are no todos, show the friendly empty state and stop here
    if (todos.length === 0) {
        todosList.innerHTML = '';
        emptyState.style.display = 'block';
        return;
    }

    // There are todos — hide the empty state
    emptyState.style.display = 'none';

    /**
     * Array.map() — transform each todo into an HTML string
     *
     * map() calls the provided function once for each element in the array
     * and returns a NEW array of the results. We then join() the array into
     * a single string with no separator between items.
     *
     * [todo1, todo2, todo3]
     *   .map(todo => createTodoHTML(todo))
     * → ['<div>...</div>', '<div>...</div>', '<div>...</div>']
     *   .join('')
     * → '<div>...</div><div>...</div><div>...</div>'
     */
    todosList.innerHTML = todos.map(todo => createTodoHTML(todo)).join('');

    /**
     * Attach event listeners to the newly created buttons
     *
     * querySelectorAll() returns a NodeList of all elements matching the
     * CSS selector. We use forEach() to iterate and add a click listener
     * to each button.
     *
     * data-* attributes:
     * HTML allows custom attributes prefixed with "data-". We use:
     *   data-id        — the todo's database ID
     *   data-completed — the todo's current completed status ("true"/"false")
     *
     * In JavaScript, dataset.id and dataset.completed read these attributes.
     * Note: dataset values are always strings, so we convert:
     *   parseInt(button.dataset.id)              → number
     *   button.dataset.completed === 'true'      → boolean
     */
    todosList.querySelectorAll('.btn-success').forEach(button => {
        button.addEventListener('click', () => {
            const todoId    = parseInt(button.dataset.id);
            const completed = button.dataset.completed === 'true';
            toggleTodo(todoId, completed);
        });
    });

    todosList.querySelectorAll('.btn-danger').forEach(button => {
        button.addEventListener('click', () => {
            const todoId = parseInt(button.dataset.id);
            deleteTodo(todoId);
        });
    });
}


/**
 * createTodoHTML(todo) — Build the HTML string for one todo card
 * ---------------------------------------------------------------
 * PURPOSE:
 * Converts a single todo object into an HTML string that can be inserted
 * into the page. This keeps the rendering logic separate from the data
 * fetching logic (separation of concerns).
 *
 * TEMPLATE LITERALS (backtick strings):
 * Template literals let us write multi-line strings and embed JavaScript
 * expressions using ${expression} syntax. This is much cleaner than
 * concatenating strings with +:
 *
 *   // Old way:
 *   '<h3>' + todo.title + '</h3>'
 *
 *   // Template literal:
 *   `<h3>${todo.title}</h3>`
 *
 * CONDITIONAL RENDERING:
 * We use the ternary operator (condition ? valueIfTrue : valueIfFalse)
 * to conditionally include HTML:
 *   todo.completed ? 'completed' : ''
 *   → 'completed' if done, '' (empty string) if not
 *
 * SECURITY — escapeHtml():
 * ALL user-supplied text (title, description) is passed through escapeHtml()
 * before being inserted into innerHTML. This prevents XSS attacks — see
 * the escapeHtml() function below for a full explanation.
 *
 * @param {Object} todo - A todo object from the API
 * @returns {string}    - An HTML string representing the todo card
 */
function createTodoHTML(todo) {
    /**
     * Format the ISO date string into a human-readable format
     *
     * The API returns dates as ISO 8601 strings: "2026-03-02T10:00:00"
     * new Date() parses this into a JavaScript Date object.
     * toLocaleDateString() formats it according to the user's locale.
     */
    const date = new Date(todo.created_at);
    const formattedDate = date.toLocaleDateString('en-GB', {
        year:   'numeric',
        month:  'short',
        day:    'numeric',
        hour:   '2-digit',
        minute: '2-digit'
    });

    /**
     * Determine CSS class and button label based on completion status
     *
     * The 'completed' CSS class (defined in styles.css) applies:
     *   - Muted background colour
     *   - Strikethrough on the title
     *   - Reduced opacity
     */
    const completedClass = todo.completed ? 'completed' : '';
    const buttonText     = todo.completed ? '↩️ Undo' : '✓ Complete';

    /**
     * The template literal below builds the full HTML for one todo card.
     *
     * Notice the conditional description line:
     *   ${todo.description ? `<p>...</p>` : ''}
     * This uses a ternary inside the template literal to only render the
     * description paragraph if a description exists.
     */
    return `
        <div class="todo-item ${completedClass}">
            <div class="todo-header">
                <h3 class="todo-title">${escapeHtml(todo.title)}</h3>
            </div>
            ${todo.description
                ? `<p class="todo-description">${escapeHtml(todo.description)}</p>`
                : ''
            }
            <div class="todo-meta">
                <span class="todo-date">📅 ${formattedDate}</span>
                <div class="todo-actions">
                    <button
                        class="btn btn-success"
                        data-id="${todo.id}"
                        data-completed="${todo.completed}"
                    >
                        ${buttonText}
                    </button>
                    <button
                        class="btn btn-danger"
                        data-id="${todo.id}"
                    >
                        🗑️ Delete
                    </button>
                </div>
            </div>
        </div>
    `;
}


/**
 * escapeHtml(text) — Prevent XSS attacks
 * ----------------------------------------
 * PURPOSE:
 * Converts special HTML characters in user-supplied text into safe
 * HTML entities so they are displayed as text, not executed as code.
 *
 * WHAT IS XSS (Cross-Site Scripting)?
 * If a user enters this as a todo title:
 *   <script>alert('hacked!')</script>
 *
 * And we insert it directly into innerHTML:
 *   element.innerHTML = todo.title;  // DANGEROUS!
 *
 * The browser would execute the script tag, allowing an attacker to
 * run arbitrary JavaScript in other users' browsers — stealing cookies,
 * redirecting to malicious sites, etc.
 *
 * HOW THIS FUNCTION WORKS:
 * We create a temporary <div> element (never added to the page),
 * set its textContent (which is always treated as plain text, never HTML),
 * then read back its innerHTML (which has the special characters escaped).
 *
 * Example:
 *   input:  '<script>alert("xss")</script>'
 *   output: '<script>alert("xss")</script>'
 *
 * The browser renders the output as visible text, not as a script tag.
 *
 * @param {string} text - Raw user input to sanitise
 * @returns {string}    - HTML-safe escaped string
 */
function escapeHtml(text) {
    // Create a temporary element — it is never inserted into the page
    const div = document.createElement('div');
    // textContent treats the value as plain text, escaping any HTML characters
    div.textContent = text;
    // innerHTML now contains the escaped version — safe to use in templates
    return div.innerHTML;
}


/**
 * setLoadingState(isLoading) — Show or hide the loading spinner
 * --------------------------------------------------------------
 * PURPOSE:
 * Provides visual feedback while an API request is in flight.
 * Hides the todo list during loading to avoid showing stale data.
 *
 * WHY SHOW A LOADING STATE?
 * Network requests take time (milliseconds to seconds). Without a loading
 * indicator, the user might think the app is broken and click again,
 * causing duplicate requests. A spinner communicates "please wait".
 *
 * @param {boolean} isLoading - true to show spinner, false to hide it
 */
function setLoadingState(isLoading) {
    const loading   = document.getElementById('loading');
    const todosList = document.getElementById('todos-list');

    // Keep appState in sync with the UI
    appState.isLoading = isLoading;

    if (isLoading) {
        loading.style.display   = 'flex';   // show spinner
        todosList.style.display = 'none';   // hide list
    } else {
        loading.style.display   = 'none';   // hide spinner
        todosList.style.display = 'flex';   // show list
    }
}


/**
 * showErrorState(message) — Display a full-section error message
 * ---------------------------------------------------------------
 * PURPOSE:
 * Used when the app cannot load data at all (e.g. backend is offline).
 * Shows a persistent error panel with a Retry button that reloads the page.
 *
 * DIFFERENCE FROM showError():
 * - showErrorState() replaces the entire todo list area with an error panel
 * - showError()      shows a quick alert for action-level failures (create/delete)
 *
 * @param {string} message - Human-readable description of what went wrong
 */
function showErrorState(message) {
    const errorState   = document.getElementById('error-state');
    const errorMessage = document.getElementById('error-message');
    const todosList    = document.getElementById('todos-list');
    const emptyState   = document.getElementById('empty-state');

    // Populate the error message paragraph
    errorMessage.textContent = message;

    // Show the error panel, hide everything else
    errorState.style.display  = 'block';
    todosList.style.display   = 'none';
    emptyState.style.display  = 'none';
}


/**
 * showError(message) — Show a transient error alert
 * ---------------------------------------------------
 * PURPOSE:
 * Used for action-level errors (e.g. create/update/delete failed).
 * The browser's built-in alert() is simple but effective for learning.
 *
 * IN A PRODUCTION APP:
 * You would replace alert() with a "toast" notification — a small message
 * that appears briefly at the corner of the screen and fades away.
 * Libraries like Toastify or custom CSS animations handle this elegantly.
 *
 * @param {string} message - Error message to display to the user
 */
function showError(message) {
    alert(message);
}


/**
 * clearForm() — Reset the input form after a successful submission
 * -----------------------------------------------------------------
 * PURPOSE:
 * Clears the title and description fields and returns focus to the
 * title input so the user can immediately start typing the next todo.
 *
 * WHY RETURN FOCUS?
 * After clicking "Add Todo", the button receives focus. By explicitly
 * moving focus back to the title input, we improve keyboard accessibility
 * and speed up rapid data entry (the user doesn't need to click again).
 */
function clearForm() {
    document.getElementById('todo-title').value       = '';
    document.getElementById('todo-description').value = '';

    // Return focus to the title field for fast sequential entry
    document.getElementById('todo-title').focus();
}


// ============================================================================
// SECTION 6: DEBUGGING UTILITIES
// ============================================================================

/**
 * logState() — Inspect the current application state
 * ----------------------------------------------------
 * PURPOSE:
 * A developer utility that prints the current appState to the browser
 * console. Useful for debugging without adding console.log() everywhere.
 *
 * HOW TO USE:
 * Open the browser's Developer Tools (F12 or Cmd+Option+I on Mac),
 * go to the Console tab, and type: logState()
 *
 * You'll see the current todos array, isLoading flag, and any error.
 */
function logState() {
    console.log('📊 Current App State:', appState);
}

// Expose logState on the global window object so it's callable from the console
window.logState = logState;


/**
 * Module exports — for unit testing
 * -----------------------------------
 * When this file is loaded by a test runner (like Jest) via Node.js,
 * module.exports makes the functions importable in test files.
 *
 * In a plain browser context, 'module' is not defined, so this block
 * is safely skipped (the typeof check prevents a ReferenceError).
 */
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        fetchTodos,
        createTodo,
        toggleTodo,
        deleteTodo,
        escapeHtml
    };
}

console.log('📝 Todo App JavaScript loaded successfully!');

// Made with Bob