# Portfolio feedback: approval video walkthrough

This is a plan for recording actual behavior after deployment. It is not evidence that a recording or live deployment already exists.

## Prepare

Use a fresh customer account and a separately provisioned admin account. Keep the Cloudflare URL, repository, a successful CI run, and `/api/health` available. Use sample address details rather than your home address. Record the browser and speak through the interactions if helpful.

## Suggested 5–7 minute recording

1. **Introduce the application (20 seconds).** Show the storefront and explain that Next.js provides the interface, Python FastAPI handles the business rules, and a hosted SQLite-compatible database persists data.
2. **Enter data and validate it (45 seconds).** Create a customer account. First show that an invalid email, short password, or missing name is rejected. Correct the fields and submit. Sign out and sign in again to show the account persists.
3. **See results based on input (40 seconds).** Filter the catalog by category, search for a product, change the maximum price, and sort by price. Open a product and choose a size where available.
4. **Create, read, update, and delete cart records (45 seconds).** Add two items, increase one quantity, and remove the other. Refresh the page to show the saved bag. Explain that the guest bag uses browser storage and the signed-in bag uses the backend database.
5. **Validate checkout and create an order (60 seconds).** Continue to checkout. Show an invalid offer code and postal code, correct them, apply `TRAIL10` to a qualifying subtotal, and switch the delivery option. Point out the recalculated totals. Place a demo order. Show its saved items, address, total, and status in order history. No real payment is made.
6. **Create, update, and delete a review (40 seconds).** Open the purchased product. Write a review, edit it, and delete it. Show that the aggregate rating changes. Optionally show saving and removing a wishlist item.
7. **Manage backend records as an administrator (70 seconds).** Sign in with the admin account and open Store dashboard. Create a new product, edit its price and stock, show the changes on the storefront, archive it, show that it disappears, then restore it. Explain that archiving keeps historical orders intact. Review the management activity log.
8. **Demonstrate the order lifecycle (40 seconds).** Move an order from confirmed to packing to shipped. Refresh the customer order page to show the status timeline. For a different unshipped order, cancel and show that inventory is restored. A cancelled or shipped order cannot be cancelled again.
9. **Show DevOps evidence (40 seconds).** Open the actual GitHub Actions run: Python integration tests, TypeScript checks, and production build. Show the two Dockerfiles, Compose configuration, API health response, request ID/timing headers, and the deployment tied to the repository commit. Show only successful operations you actually performed.

## Feedback mapping

| Instructor concern            | Visible evidence                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| Enter data                    | Registration, search, address, review, product editor                               |
| Results based on data         | Search results, sorting, live totals, ratings, dashboard statistics                 |
| Validation checks             | Email/password rules, postal code, offer eligibility, stock limits, required fields |
| Entries in a backend database | Customer, cart, wishlist, review, order, product records                            |
| Update records                | Quantities, review text/rating, price, stock, fulfilment status                     |
| Delete records                | Delete a cart line, review, or saved item; archive a product with restore support   |

Record the live website and its actual results. Do not present this guide, seed content, or tests as a substitute for the requested recording.
