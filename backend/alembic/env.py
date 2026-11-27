from alembic import context
from app.config import settings
from app.database import Base, engine
import app.models  # noqa: register tables
def run():
    with engine.connect() as c:
        context.configure(connection=c, target_metadata=Base.metadata, render_as_batch=True)  # batch mode for SQLite
        with context.begin_transaction(): context.run_migrations()
run()
