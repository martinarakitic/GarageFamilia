"""Automatizirani testovi poslovnih pravila za dozvole vezane uz vlasništvo nad vijestima."""

import unittest
from unittest.mock import Mock, patch

from backend.errors import ApplicationError
from backend.services.news import update_news

class NewsPermissionTests(unittest.TestCase):
    def test_editor_cannot_update_another_authors_news(self):
        connection = Mock()
        cursor = Mock()
        connection.cursor.return_value = cursor
        editor = {"id": 7, "uloga": "urednik"}
        other_authors_news = {"autor_id": 1}

        with (
            patch(
                "backend.services.news.news_repository.get_news_for_update",
                return_value=other_authors_news,
            ),
            patch("backend.services.news.news_repository.update_news_fields") as update_fields,
            patch("backend.services.news.close_database"),
        ):
            with self.assertRaises(ApplicationError) as raised:
                update_news(
                    lambda: connection,
                    editor,
                    5,
                    {"title": "Pokušaj izmjene tuđe vijesti"},
                )

        self.assertEqual(raised.exception.status_code, 403)
        connection.rollback.assert_called_once_with()
        connection.commit.assert_not_called()
        update_fields.assert_not_called()


if __name__ == "__main__":
    unittest.main()
