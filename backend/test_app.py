"""
Unit Tests for Todo Application API
====================================
Tests every endpoint in app.py with both happy-path and error scenarios
to achieve ≥90% code coverage.

Test strategy:
- Each test uses an isolated in-memory SQLite database (no file I/O).
- The Flask test client simulates HTTP requests without a running server.
- Fixtures set up and tear down the app context around every test.
- unittest.mock.patch is used to simulate database failures for error branches.

Run with:
    pytest test_app.py -v --cov=app --cov=models --cov=database --cov-report=term-missing
"""

import pytest
import json
from unittest.mock import patch, MagicMock
from app import app
from database import db as _db


# ============================================================================
# FIXTURES
# ============================================================================

@pytest.fixture
def client():
    """
    Provide a Flask test client backed by an in-memory SQLite database.

    Using an in-memory database means:
    - Tests are fast (no disk I/O).
    - Tests are isolated (each test starts with a clean database).
    - No leftover .db files after the test run.
    """
    app.config['TESTING'] = True
    app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///:memory:'

    with app.app_context():
        _db.create_all()
        yield app.test_client()
        _db.session.remove()
        _db.drop_all()


@pytest.fixture
def sample_todo(client):
    """
    Create and return a single todo via the API for use in tests that
    need a pre-existing record (GET one, PUT, DELETE).
    """
    response = client.post(
        '/api/todos',
        data=json.dumps({'title': 'Sample Todo', 'description': 'Sample description'}),
        content_type='application/json'
    )
    return response.get_json()


# ============================================================================
# HEALTH CHECK  —  GET /api/health
# ============================================================================

class TestHealthCheck:
    """Tests for the GET /api/health endpoint."""

    def test_health_returns_200(self, client):
        """Health endpoint should always return HTTP 200."""
        response = client.get('/api/health')
        assert response.status_code == 200

    def test_health_returns_healthy_status(self, client):
        """Response body should contain status: healthy."""
        response = client.get('/api/health')
        data = response.get_json()
        assert data['status'] == 'healthy'

    def test_health_returns_timestamp(self, client):
        """Response body should include a timestamp field."""
        response = client.get('/api/health')
        data = response.get_json()
        assert 'timestamp' in data
        assert data['timestamp'] is not None


# ============================================================================
# GET ALL TODOS  —  GET /api/todos
# ============================================================================

class TestGetTodos:
    """Tests for the GET /api/todos endpoint."""

    def test_get_todos_returns_200(self, client):
        """Should return HTTP 200 even when the database is empty."""
        response = client.get('/api/todos')
        assert response.status_code == 200

    def test_get_todos_returns_empty_list_initially(self, client):
        """Should return an empty JSON array when no todos exist."""
        response = client.get('/api/todos')
        data = response.get_json()
        assert data == []

    def test_get_todos_returns_all_todos(self, client, sample_todo):
        """Should return all todos after one has been created."""
        response = client.get('/api/todos')
        data = response.get_json()
        assert len(data) == 1
        assert data[0]['title'] == 'Sample Todo'

    def test_get_todos_ordered_newest_first(self, client):
        """Todos should be returned in descending creation order."""
        client.post('/api/todos',
                    data=json.dumps({'title': 'First'}),
                    content_type='application/json')
        client.post('/api/todos',
                    data=json.dumps({'title': 'Second'}),
                    content_type='application/json')

        response = client.get('/api/todos')
        data = response.get_json()
        assert data[0]['title'] == 'Second'
        assert data[1]['title'] == 'First'

    def test_get_todos_response_contains_expected_fields(self, client, sample_todo):
        """Each todo in the list should have all required fields."""
        response = client.get('/api/todos')
        todo = response.get_json()[0]
        for field in ('id', 'title', 'description', 'completed', 'created_at'):
            assert field in todo


# ============================================================================
# GET SINGLE TODO  —  GET /api/todos/<id>
# ============================================================================

class TestGetTodo:
    """Tests for the GET /api/todos/<id> endpoint."""

    def test_get_todo_returns_200(self, client, sample_todo):
        """Should return HTTP 200 for an existing todo."""
        todo_id = sample_todo['id']
        response = client.get(f'/api/todos/{todo_id}')
        assert response.status_code == 200

    def test_get_todo_returns_correct_todo(self, client, sample_todo):
        """Should return the exact todo that was requested."""
        todo_id = sample_todo['id']
        response = client.get(f'/api/todos/{todo_id}')
        data = response.get_json()
        assert data['id'] == todo_id
        assert data['title'] == 'Sample Todo'
        assert data['description'] == 'Sample description'

    def test_get_todo_returns_404_for_missing_id(self, client):
        """Should return HTTP 404 when the todo does not exist."""
        response = client.get('/api/todos/9999')
        assert response.status_code == 404

    def test_get_todo_404_response_is_not_found(self, client):
        """A second request to the same missing ID should also return 404."""
        response = client.get('/api/todos/9999')
        assert response.status_code == 404
        response2 = client.get('/api/todos/8888')
        assert response2.status_code == 404


# ============================================================================
# CREATE TODO  —  POST /api/todos
# ============================================================================

class TestCreateTodo:
    """Tests for the POST /api/todos endpoint."""

    def test_create_todo_returns_201(self, client):
        """Successful creation should return HTTP 201 Created."""
        response = client.post(
            '/api/todos',
            data=json.dumps({'title': 'New Todo'}),
            content_type='application/json'
        )
        assert response.status_code == 201

    def test_create_todo_returns_created_object(self, client):
        """Response body should contain the newly created todo."""
        response = client.post(
            '/api/todos',
            data=json.dumps({'title': 'New Todo', 'description': 'Details'}),
            content_type='application/json'
        )
        data = response.get_json()
        assert data['title'] == 'New Todo'
        assert data['description'] == 'Details'
        assert data['completed'] is False
        assert 'id' in data
        assert 'created_at' in data

    def test_create_todo_without_description(self, client):
        """Description is optional; omitting it should still succeed."""
        response = client.post(
            '/api/todos',
            data=json.dumps({'title': 'No Description'}),
            content_type='application/json'
        )
        assert response.status_code == 201
        data = response.get_json()
        assert data['title'] == 'No Description'

    def test_create_todo_missing_title_returns_400(self, client):
        """Missing title should return HTTP 400 Bad Request."""
        response = client.post(
            '/api/todos',
            data=json.dumps({'description': 'No title here'}),
            content_type='application/json'
        )
        assert response.status_code == 400

    def test_create_todo_missing_title_error_message(self, client):
        """400 response should include a descriptive error message."""
        response = client.post(
            '/api/todos',
            data=json.dumps({}),
            content_type='application/json'
        )
        data = response.get_json()
        assert 'error' in data
        assert 'Title' in data['error'] or 'title' in data['error']

    def test_create_todo_empty_body_returns_400(self, client):
        """Sending no JSON body at all should return HTTP 400."""
        response = client.post(
            '/api/todos',
            data='',
            content_type='application/json'
        )
        assert response.status_code == 400

    def test_create_todo_persists_to_database(self, client):
        """After creation, the todo should appear in GET /api/todos."""
        client.post(
            '/api/todos',
            data=json.dumps({'title': 'Persisted Todo'}),
            content_type='application/json'
        )
        response = client.get('/api/todos')
        titles = [t['title'] for t in response.get_json()]
        assert 'Persisted Todo' in titles


# ============================================================================
# UPDATE TODO  —  PUT /api/todos/<id>
# ============================================================================

class TestUpdateTodo:
    """Tests for the PUT /api/todos/<id> endpoint."""

    def test_update_todo_returns_200(self, client, sample_todo):
        """Successful update should return HTTP 200."""
        todo_id = sample_todo['id']
        response = client.put(
            f'/api/todos/{todo_id}',
            data=json.dumps({'title': 'Updated Title'}),
            content_type='application/json'
        )
        assert response.status_code == 200

    def test_update_todo_title(self, client, sample_todo):
        """Should update the title field."""
        todo_id = sample_todo['id']
        response = client.put(
            f'/api/todos/{todo_id}',
            data=json.dumps({'title': 'Updated Title'}),
            content_type='application/json'
        )
        data = response.get_json()
        assert data['title'] == 'Updated Title'

    def test_update_todo_description(self, client, sample_todo):
        """Should update the description field."""
        todo_id = sample_todo['id']
        response = client.put(
            f'/api/todos/{todo_id}',
            data=json.dumps({'description': 'New description'}),
            content_type='application/json'
        )
        data = response.get_json()
        assert data['description'] == 'New description'

    def test_update_todo_mark_completed(self, client, sample_todo):
        """Should mark a todo as completed."""
        todo_id = sample_todo['id']
        response = client.put(
            f'/api/todos/{todo_id}',
            data=json.dumps({'completed': True}),
            content_type='application/json'
        )
        data = response.get_json()
        assert data['completed'] is True

    def test_update_todo_undo_completed(self, client, sample_todo):
        """Should be able to toggle completed back to False."""
        todo_id = sample_todo['id']
        # First mark as complete
        client.put(f'/api/todos/{todo_id}',
                   data=json.dumps({'completed': True}),
                   content_type='application/json')
        # Then undo
        response = client.put(
            f'/api/todos/{todo_id}',
            data=json.dumps({'completed': False}),
            content_type='application/json'
        )
        data = response.get_json()
        assert data['completed'] is False

    def test_update_todo_partial_update_preserves_other_fields(self, client, sample_todo):
        """Updating one field should not overwrite other fields."""
        todo_id = sample_todo['id']
        response = client.put(
            f'/api/todos/{todo_id}',
            data=json.dumps({'completed': True}),
            content_type='application/json'
        )
        data = response.get_json()
        # Title and description should be unchanged
        assert data['title'] == 'Sample Todo'
        assert data['description'] == 'Sample description'

    def test_update_todo_returns_404_for_missing_id(self, client):
        """Should return HTTP 404 when the todo does not exist."""
        response = client.put(
            '/api/todos/9999',
            data=json.dumps({'title': 'Ghost'}),
            content_type='application/json'
        )
        assert response.status_code == 404

    def test_update_all_fields_at_once(self, client, sample_todo):
        """Should update all three fields in a single request."""
        todo_id = sample_todo['id']
        response = client.put(
            f'/api/todos/{todo_id}',
            data=json.dumps({
                'title': 'All Updated',
                'description': 'All new',
                'completed': True
            }),
            content_type='application/json'
        )
        data = response.get_json()
        assert data['title'] == 'All Updated'
        assert data['description'] == 'All new'
        assert data['completed'] is True


# ============================================================================
# DELETE TODO  —  DELETE /api/todos/<id>
# ============================================================================

class TestDeleteTodo:
    """Tests for the DELETE /api/todos/<id> endpoint."""

    def test_delete_todo_returns_200(self, client, sample_todo):
        """Successful deletion should return HTTP 200."""
        todo_id = sample_todo['id']
        response = client.delete(f'/api/todos/{todo_id}')
        assert response.status_code == 200

    def test_delete_todo_returns_success_message(self, client, sample_todo):
        """Response body should contain a success message."""
        todo_id = sample_todo['id']
        response = client.delete(f'/api/todos/{todo_id}')
        data = response.get_json()
        assert 'message' in data
        assert 'deleted' in data['message'].lower()

    def test_delete_todo_removes_from_database(self, client, sample_todo):
        """After deletion, the todo should no longer appear in GET /api/todos."""
        todo_id = sample_todo['id']
        client.delete(f'/api/todos/{todo_id}')
        response = client.get('/api/todos')
        data = response.get_json()
        ids = [t['id'] for t in data]
        assert todo_id not in ids

    def test_delete_todo_returns_404_for_missing_id(self, client):
        """Should return HTTP 404 when the todo does not exist."""
        response = client.delete('/api/todos/9999')
        assert response.status_code == 404

    def test_delete_todo_second_delete_returns_404(self, client, sample_todo):
        """Deleting the same todo twice should return 404 on the second attempt."""
        todo_id = sample_todo['id']
        client.delete(f'/api/todos/{todo_id}')
        response = client.delete(f'/api/todos/{todo_id}')
        assert response.status_code == 404


# ============================================================================
# TODO MODEL  —  to_dict()
# ============================================================================

class TestTodoModel:
    """Tests for the Todo model's to_dict() serialisation method."""

    def test_to_dict_contains_all_fields(self, client, sample_todo):
        """to_dict() output (via API) should include all expected keys."""
        for field in ('id', 'title', 'description', 'completed', 'created_at'):
            assert field in sample_todo

    def test_to_dict_completed_defaults_to_false(self, client, sample_todo):
        """Newly created todos should have completed=False."""
        assert sample_todo['completed'] is False

    def test_to_dict_created_at_is_iso_string(self, client, sample_todo):
        """created_at should be a non-empty ISO 8601 string."""
        from datetime import datetime
        created_at = sample_todo['created_at']
        assert created_at is not None
        # Should parse without raising an exception
        datetime.fromisoformat(created_at)

# Made with Bob


# ============================================================================
# ERROR BRANCH TESTS  —  database failure simulation
# ============================================================================

class TestGetTodosError:
    """Force a DB error on GET /api/todos to cover the 500 branch."""

    def test_get_todos_returns_500_on_db_error(self, client):
        """Should return HTTP 500 when the database query raises an exception."""
        with patch('app.Todo') as mock_todo:
            mock_todo.query.order_by.side_effect = Exception('DB connection lost')
            response = client.get('/api/todos')
        assert response.status_code == 500
        data = response.get_json()
        assert 'error' in data


class TestCreateTodoError:
    """Force a DB commit error on POST /api/todos to cover the 500 branch."""

    def test_create_todo_returns_500_on_db_error(self, client):
        """Should return HTTP 500 and roll back when db.session.commit() fails."""
        with patch('app.db.session') as mock_session:
            mock_session.add = MagicMock()
            mock_session.commit.side_effect = Exception('Disk full')
            mock_session.rollback = MagicMock()
            response = client.post(
                '/api/todos',
                data=json.dumps({'title': 'Fail Todo'}),
                content_type='application/json'
            )
        assert response.status_code == 500
        data = response.get_json()
        assert 'error' in data


class TestUpdateTodoError:
    """Force a DB commit error on PUT /api/todos/<id> to cover the 500 branch."""

    def test_update_todo_returns_500_on_db_error(self, client, sample_todo):
        """Should return HTTP 500 and roll back when db.session.commit() fails."""
        todo_id = sample_todo['id']
        with patch('app.db.session') as mock_session:
            mock_session.commit.side_effect = Exception('Lock timeout')
            mock_session.rollback = MagicMock()
            response = client.put(
                f'/api/todos/{todo_id}',
                data=json.dumps({'title': 'Crash'}),
                content_type='application/json'
            )
        assert response.status_code == 500
        data = response.get_json()
        assert 'error' in data


class TestDeleteTodoError:
    """Force a DB commit error on DELETE /api/todos/<id> to cover the 500 branch."""

    def test_delete_todo_returns_500_on_db_error(self, client, sample_todo):
        """Should return HTTP 500 and roll back when db.session.commit() fails."""
        todo_id = sample_todo['id']
        with patch('app.db.session') as mock_session:
            mock_session.delete = MagicMock()
            mock_session.commit.side_effect = Exception('Constraint violation')
            mock_session.rollback = MagicMock()
            response = client.delete(f'/api/todos/{todo_id}')
        assert response.status_code == 500
        data = response.get_json()
        assert 'error' in data
