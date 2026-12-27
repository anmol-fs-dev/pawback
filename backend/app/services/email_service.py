import logging
import smtplib
from email.message import EmailMessage
from typing import Protocol

from app.core.config import get_settings

logger = logging.getLogger("app.email")


class EmailProvider(Protocol):
    def send_email(
        self, *, to: str, subject: str, body_text: str, body_html: str | None = None
    ) -> None: ...


class ConsoleEmailProvider:
    """Development email provider that logs emails instead of transmitting externally."""

    def send_email(
        self, *, to: str, subject: str, body_text: str, body_html: str | None = None
    ) -> None:
        logger.info("[CONSOLE EMAIL] to=%s subject=%r body=%s", to, subject, body_text)


class SMTPEmailProvider:
    def __init__(
        self,
        *,
        host: str,
        port: int,
        username: str | None,
        password: str | None,
        use_tls: bool,
        sender: str,
    ) -> None:
        self.host = host
        self.port = port
        self.username = username
        self.password = password
        self.use_tls = use_tls
        self.sender = sender

    def send_email(
        self, *, to: str, subject: str, body_text: str, body_html: str | None = None
    ) -> None:
        msg = EmailMessage()
        msg["From"] = self.sender
        msg["To"] = to
        msg["Subject"] = subject
        msg.set_content(body_text)
        if body_html:
            msg.add_alternative(body_html, subtype="html")

        with smtplib.SMTP(self.host, self.port, timeout=15) as server:
            if self.use_tls:
                server.starttls()
            if self.username and self.password:
                server.login(self.username, self.password)
            server.send_message(msg)


def get_email_provider() -> EmailProvider:
    settings = get_settings()
    if settings.email_provider == "smtp" and settings.smtp_host:
        return SMTPEmailProvider(
            host=settings.smtp_host,
            port=settings.smtp_port,
            username=settings.smtp_username,
            password=settings.smtp_password,
            use_tls=settings.smtp_use_tls,
            sender=settings.email_from,
        )
    return ConsoleEmailProvider()


class EmailService:
    def __init__(self, provider: EmailProvider | None = None) -> None:
        self.provider = provider or get_email_provider()
        self.settings = get_settings()

    def send_verification_email(self, *, to_email: str, full_name: str, token: str) -> None:
        verify_url = f"{self.settings.frontend_url}/verify-email?token={token}"
        self.provider.send_email(
            to=to_email,
            subject="Verify your Pawback email address",
            body_text=(
                f"Hi {full_name},\n\n"
                f"Welcome to Pawback! Please verify your email address using the link below:\n\n"
                f"{verify_url}\n\n"
                f"This link expires in {self.settings.email_verification_expire_hours} hours.\n"
                f"If you did not create this account, you can safely ignore this message."
            ),
        )

    def send_password_reset_email(self, *, to_email: str, full_name: str, token: str) -> None:
        reset_url = f"{self.settings.frontend_url}/reset-password?token={token}"
        self.provider.send_email(
            to=to_email,
            subject="Reset your Pawback password",
            body_text=(
                f"Hi {full_name},\n\n"
                f"We received a request to reset your Pawback password. "
                f"Use the link below to set a new password:\n\n"
                f"{reset_url}\n\n"
                f"This link expires in {self.settings.password_reset_expire_minutes} minutes.\n"
                f"If you did not request this change, please ignore this email."
            ),
        )

    def send_order_confirmation_email(
        self,
        *,
        to_email: str,
        customer_name: str,
        order_id: str,
        order_number: str,
        total_paise: int,
        razorpay_payment_id: str,
        items_summary: str,
        activation_instructions: str | None = None,
    ) -> None:
        order_url = f"{self.settings.frontend_url.rstrip('/')}/dashboard/orders/{order_id}"
        amount_inr = f"₹{total_paise / 100:,.2f}"
        activation_block = f"\n{activation_instructions}\n" if activation_instructions else ""
        self.provider.send_email(
            to=to_email,
            subject=f"Order confirmed — {order_number} (Pawback)",
            body_text=(
                f"Hi {customer_name},\n\n"
                f"Thank you for your order! Your payment of {amount_inr} has been verified "
                f"and captured (payment ref: {razorpay_payment_id}).\n\n"
                f"Order Number: {order_number}\n"
                f"Status: Production Queue\n"
                f"Items:\n{items_summary}\n"
                f"{activation_block}\n"
                f"Manufacturing Note: {self.settings.manufacturing_lead_time_text}\n\n"
                f"Track your order status anytime here:\n{order_url}\n"
            ),
        )

    def send_order_status_email(
        self,
        *,
        to_email: str,
        customer_name: str,
        order_id: str,
        order_number: str,
        fulfilment_status: str,
        note: str | None = None,
    ) -> None:
        order_url = f"{self.settings.frontend_url.rstrip('/')}/dashboard/orders/{order_id}"
        pretty = fulfilment_status.replace("_", " ").title()
        note_block = f"\nNote from our team: {note}\n" if note else ""
        self.provider.send_email(
            to=to_email,
            subject=f"Order update: {pretty} — {order_number} (Pawback)",
            body_text=(
                f"Hi {customer_name},\n\n"
                f"Your Pawback order {order_number} has been updated to: {pretty}.\n"
                f"{note_block}\n"
                f"View full order details here:\n{order_url}\n"
            ),
        )
