class ApplicationError(Exception):
    """Očekivana pogreška sigurna za prikaz korisniku, koju uzrokuje aplikacijska usluga."""

    def __init__(self, status_code: int, public_message: str):
        super().__init__(public_message)
        self.status_code = status_code
        self.public_message = public_message