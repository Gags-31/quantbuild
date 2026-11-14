"""Curated project templates and prompt wizard data."""
from __future__ import annotations

from typing import Any

TEMPLATES: list[dict[str, Any]] = [
    {
        "id": "saas-starter",
        "name": "SaaS Starter",
        "category": "Business",
        "description": "Multi-tenant SaaS with users, subscriptions, projects, and billing.",
        "requirement": "Build a SaaS platform where users can sign up, create projects, invite team members, manage subscriptions and invoices, and view an admin dashboard.",
        "features": ["Auth & RBAC", "Projects", "Subscriptions", "Invoices", "Admin"],
    },
    {
        "id": "marketplace",
        "name": "Marketplace",
        "category": "Commerce",
        "description": "Two-sided marketplace with listings, orders, payments, and reviews.",
        "requirement": "Build an e-commerce marketplace where sellers list products, customers browse, add to cart, checkout, pay, track orders, leave reviews, and receive notifications.",
        "features": ["Catalog", "Cart & Checkout", "Payments", "Orders", "Reviews"],
    },
    {
        "id": "lms",
        "name": "Learning Platform (LMS)",
        "category": "Education",
        "description": "Courses, lessons, enrollments, progress, and certificates.",
        "requirement": "Build an online learning platform where instructors create courses and lessons, students enroll, track progress, submit reviews, and admins manage the catalog.",
        "features": ["Courses & Lessons", "Enrollments", "Progress", "Reviews"],
    },
    {
        "id": "clinic",
        "name": "Clinic & Appointments",
        "category": "Healthcare",
        "description": "Patients, doctors, availability, bookings, and notifications.",
        "requirement": "Build a healthcare appointment system where patients find doctors, view availability, book appointments, receive notifications, and doctors manage schedules.",
        "features": ["Doctor search", "Availability", "Bookings", "Notifications"],
    },
    {
        "id": "inventory",
        "name": "Inventory & Orders",
        "category": "Operations",
        "description": "Products, stock, suppliers, purchase orders, and invoices.",
        "requirement": "Build an inventory management system to track products, stock levels, categories, suppliers, purchase orders, and invoices with role-based access.",
        "features": ["Stock tracking", "Suppliers", "Orders", "Invoices"],
    },
    {
        "id": "helpdesk",
        "name": "Helpdesk / Tickets",
        "category": "Support",
        "description": "Tickets, comments, assignments, SLA-style statuses, and notifications.",
        "requirement": "Build a helpdesk platform where users submit support tickets, agents are assigned, comment on tickets, update status and priority, and receive notifications.",
        "features": ["Tickets", "Assignments", "Comments", "Statuses"],
    },
    {
        "id": "events",
        "name": "Events & Ticketing",
        "category": "Events",
        "description": "Events, ticket types, bookings, payments, and attendees.",
        "requirement": "Build an event ticketing platform where organizers create events, attendees browse events, book tickets, pay, and receive confirmations and notifications.",
        "features": ["Events", "Tickets", "Payments", "Attendees"],
    },
    {
        "id": "blog-cms",
        "name": "Blog / CMS",
        "category": "Content",
        "description": "Posts, categories, tags, comments, and editorial roles.",
        "requirement": "Build a content publishing platform where authors write posts, editors review and publish, readers browse by category and tags, and leave comments.",
        "features": ["Posts", "Categories & Tags", "Comments", "Roles"],
    },
]

WIZARD_STEPS = [
    {"id": "domain", "label": "Domain", "prompt": "What kind of application are you building?", "options": [t["category"] for t in TEMPLATES]},
    {"id": "roles", "label": "Users & Roles", "prompt": "Who will use it?", "options": ["Customer", "Admin", "Seller", "Manager", "Staff", "Guest"]},
    {"id": "entities", "label": "Core Data", "prompt": "What are the main things you manage?", "options": ["Users", "Products", "Orders", "Payments", "Appointments", "Tickets", "Courses", "Projects"]},
    {"id": "features", "label": "Key Features", "prompt": "What must it do?", "options": ["Authentication", "Search & filters", "Dashboard & analytics", "Notifications", "Payments", "File uploads", "Export CSV"]},
]


def list_templates() -> list[dict[str, Any]]:
    return TEMPLATES


def get_template(template_id: str) -> dict[str, Any] | None:
    return next((t for t in TEMPLATES if t["id"] == template_id), None)


def wizard() -> dict[str, Any]:
    return {"steps": WIZARD_STEPS, "templates": TEMPLATES}


def compose_requirement(domain: str, roles: list[str], entities: list[str], features: list[str], extra: str = "") -> str:
    parts = [
        f"Build a {domain} application.",
        f"Users/roles: {', '.join(roles) if roles else 'User, Admin'}.",
        f"Core entities: {', '.join(entities) if entities else 'core domain records'}.",
        f"Key features: {', '.join(features) if features else 'authentication, dashboard, CRUD management'}.",
    ]
    if extra:
        parts.append(extra)
    return " ".join(parts)
