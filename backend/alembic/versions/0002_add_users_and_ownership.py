import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "users" not in inspector.get_table_names():
        op.create_table(
            "users",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
            sa.Column("username", sa.String(30), nullable=False),
            sa.Column("password_hash", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.UniqueConstraint("username", name="uq_users_username"),
        )
    inspector = sa.inspect(bind)
    if "user_sessions" not in inspector.get_table_names():
        op.create_table(
            "user_sessions",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
            sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
            sa.Column("token_hash", sa.CHAR(64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_user_sessions_user_id", ondelete="CASCADE"),
            sa.UniqueConstraint("token_hash", name="uq_user_sessions_token_hash"),
        )
        op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"])
    else:
        inspector = sa.inspect(bind)
        existing_indexes = {index["name"] for index in inspector.get_indexes("user_sessions")}
        if "ix_user_sessions_user_id" not in existing_indexes:
            op.create_index("ix_user_sessions_user_id", "user_sessions", ["user_id"])
    inspector = sa.inspect(bind)
    if "financial_records" not in inspector.get_table_names():
        return
    inspector = sa.inspect(bind)
    column_names = {column["name"] for column in inspector.get_columns("financial_records")}
    if "user_id" not in column_names:
        op.add_column("financial_records", sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.execute("DELETE FROM financial_records WHERE user_id IS NULL")
    op.execute("ALTER TABLE financial_records ALTER COLUMN user_id SET NOT NULL")
    inspector = sa.inspect(bind)
    existing_fks = {fk["name"] for fk in inspector.get_foreign_keys("financial_records")}
    if "fk_financial_records_user_id" not in existing_fks:
        op.create_foreign_key(
            "fk_financial_records_user_id", "financial_records", "users", ["user_id"], ["id"], ondelete="CASCADE"
        )
    inspector = sa.inspect(bind)
    existing_indexes = {index["name"] for index in inspector.get_indexes("financial_records")}
    if "ix_financial_records_user_id_created_at" not in existing_indexes:
        op.create_index(
            "ix_financial_records_user_id_created_at", "financial_records", ["user_id", sa.text("created_at DESC")]
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "financial_records" in inspector.get_table_names():
        inspector = sa.inspect(bind)
        existing_indexes = {index["name"] for index in inspector.get_indexes("financial_records")}
        if "ix_financial_records_user_id_created_at" in existing_indexes:
            op.drop_index("ix_financial_records_user_id_created_at", table_name="financial_records")
        inspector = sa.inspect(bind)
        existing_fks = {fk["name"] for fk in inspector.get_foreign_keys("financial_records")}
        if "fk_financial_records_user_id" in existing_fks:
            op.drop_constraint("fk_financial_records_user_id", "financial_records", type_="foreignkey")
        inspector = sa.inspect(bind)
        column_names = {column["name"] for column in inspector.get_columns("financial_records")}
        if "user_id" in column_names:
            op.drop_column("financial_records", "user_id")
    inspector = sa.inspect(bind)
    if "user_sessions" in inspector.get_table_names():
        op.drop_table("user_sessions")
    inspector = sa.inspect(bind)
    if "users" in inspector.get_table_names():
        op.drop_table("users")
