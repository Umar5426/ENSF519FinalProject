import re
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Login(Input):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def valid_email(cls, value):
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Enter a valid email address")
        return value.lower()


class Register(Login):
    name: str = Field(min_length=2, max_length=80)

    @field_validator("password")
    @classmethod
    def strong_password(cls, value):
        if not re.search(r"[A-Za-z]", value) or not re.search(r"\d", value):
            raise ValueError("Use at least one letter and one number")
        return value


class AdminSetup(Register):
    setup_token: str = Field(min_length=32, max_length=128)


class CartLine(Input):
    product_id: str = Field(max_length=80)
    size: str = Field(min_length=1, max_length=30)
    quantity: int = Field(ge=1, le=20, strict=True)


class CartUpdate(Input):
    quantity: int = Field(ge=1, le=20, strict=True)


class Address(Input):
    name: str = Field(min_length=2, max_length=80)
    line1: str = Field(min_length=5, max_length=140)
    city: str = Field(min_length=2, max_length=80)
    province: Literal["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"]
    postal_code: str = Field(max_length=10)

    @field_validator("postal_code")
    @classmethod
    def valid_postal(cls, value):
        value = value.replace(" ", "").upper()
        if not re.fullmatch(r"[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]\d[ABCEGHJ-NPRSTV-Z]\d", value):
            raise ValueError("Enter a Canadian postal code, for example T2P 1J9")
        return value[:3] + " " + value[3:]


class Checkout(Input):
    address: Address
    shipping: Literal["standard", "express"] = "standard"
    coupon: str = Field(default="", max_length=30)
    idempotency_key: str = Field(min_length=16, max_length=100, pattern=r"^[A-Za-z0-9-]+$")


class Quote(Input):
    shipping: Literal["standard", "express"] = "standard"
    coupon: str = Field(default="", max_length=30)
    province: Literal["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"] = "AB"


class Review(Input):
    rating: int = Field(ge=1, le=5, strict=True)
    title: str = Field(min_length=3, max_length=100)
    body: str = Field(min_length=10, max_length=1500)


class ProductInput(Input):
    name: str = Field(min_length=3, max_length=100)
    category: Literal["Packs", "Footwear", "Apparel", "Camp & sleep", "Accessories"]
    description: str = Field(min_length=20, max_length=3000)
    price: int = Field(gt=0, le=1_000_000, strict=True)
    compare_price: int | None = Field(default=None, gt=0, le=1_000_000)
    stock: int = Field(ge=0, le=100_000, strict=True)
    image: str = Field(default="/images/pack.svg", pattern=r"^/images/[a-z0-9-]+\.svg$", max_length=100)
    badge: str = Field(default="", max_length=40)
    color: str = Field(min_length=2, max_length=50)
    sizes: list[str] = Field(default=["One size"], min_length=1, max_length=15)
    featured: bool = False

    @field_validator("sizes")
    @classmethod
    def validate_sizes(cls, values):
        values = [v.strip() for v in values]
        if any(not v or len(v) > 30 for v in values) or len(set(values)) != len(values):
            raise ValueError("Sizes must be unique, non-empty values of up to 30 characters")
        return values


class OrderStatus(Input):
    status: Literal["packing", "shipped", "delivered", "cancelled"]
