# Administrator guide

For the dealership staff who manage the website. You need an administrator account; the
site owner or developer creates it for you. There is no public sign-up.

## Signing in and out

- Go to `/admin/login` on the website and sign in with your email and password.
- After 5 wrong attempts, sign-in is paused for 15 minutes. The message is the same
  whatever was wrong, so it does not reveal which part was incorrect.
- Your session lasts 8 hours from sign-in (the developer can change this). Use **Sign out**
  in the top bar when you finish, especially on a shared computer.
- Change your password under **Account**. It must be 12 to 72 characters. Changing it
  signs you out everywhere, including this browser; sign in again with the new password.
- Forgotten password: ask the developer to run the password-reset command for you.

## Dashboard

The dashboard shows how many listings are in each status, new enquiries, pending test
drives, the 5 latest enquiries and the confirmed test drives for the next 7 days. A test
drive is flagged when its car is no longer Available.

## Vehicles

### Adding a vehicle

1. **Vehicles → Add vehicle.** Only the title is needed to save a draft.
2. Fill in the details. A listing can be published once it has a brand, model, year,
   condition, price, fuel type, transmission, description and a primary image, plus the
   mileage for a used car. Until then, the page lists what is missing.
3. **Images:** JPEG, PNG, WebP or AVIF, up to 10 MB each, at most 20 per vehicle. Use the
   move buttons to reorder, choose the primary (cover) image and write alt text: a short description of
   the photo for people who cannot see it, such as "Front three-quarter view, white
   paint". If an upload fails, retry just that image.
4. **Preview** shows the page exactly as visitors will see it, even for a draft.
5. Save, then change the status to **Available** to publish.

### Statuses

| Status    | On the website                            | Can change to                       |
| --------- | ----------------------------------------- | ----------------------------------- |
| Draft     | Hidden                                    | Available, Reserved, Sold, Archived |
| Available | Shown; enquiries and test drives accepted | Reserved, Sold, Archived            |
| Reserved  | Shown as reserved; enquiries only         | Available, Sold, Archived           |
| Sold      | Hidden unless "Show sold cars" is on      | Available, Archived                 |
| Archived  | Hidden                                    | Draft                               |

Marking a car Reserved or Sold warns you about open test-drive requests for it. They are
not cancelled automatically: contact those customers and update each request.

### Editing, web addresses and deleting

- If someone else saved the same listing while you were editing, your save is refused
  with a message rather than overwriting their work. Reload, then make your change again.
- Changing the web address (slug) keeps the old address working: it redirects to the new one.
- **Delete** removes a listing for good only when no enquiry or test drive refers to it.
  Otherwise it is archived, so those records keep the vehicle's details.
- Changes appear on the public site straight away.

## Enquiries

- **Enquiries** lists the newest first. Filter by status, type (vehicle or general) and
  date, or search by name, email or phone. A local number such as `0300 1112233` also finds
  numbers stored in international format.
- Open an enquiry to see the message, the vehicle and contact buttons (call, WhatsApp,
  email).
- Statuses: **New → Contacted → Closed**. Mark junk as **Spam**. A Closed enquiry can be
  reopened as Contacted, and Spam can go back to New. Add an optional note with each
  change; every change is kept in the history with your name.
- The **internal note** is for your team only and is never shown to the customer.

## Test-drive requests

- A request is not an appointment until you confirm it. **Test drives** shows open
  requests (Pending and Confirmed) in appointment order.
- **Pending → Confirmed / Rejected / Cancelled**, and **Confirmed → Completed / Cancelled**.
  Completed is only possible once the appointment time has started.
- Confirming a time that overlaps another confirmed drive of the same car asks you to
  confirm again.
- If email is set up and the customer gave an email address, they are emailed when you
  confirm, reject or cancel.
- Requests are flagged when the car is no longer Available.

## Customer data and deletion requests

- If a customer asks for their data to be deleted, open the enquiry or test-drive request
  and use **Delete permanently**. This cannot be undone.
- Never copy customer details into notes, emails or spreadsheets outside the system
  unless you need to.

## Settings

**Settings** controls the whole site:

- **Dealership:** name, logo (with alt text) and About text.
- **Contact:** phone, WhatsApp, email, address, opening hours and map. For the map, paste
  the embed link from Google Maps (Share → Embed a map), OpenStreetMap (Share → HTML) or
  Bing Maps. Other map sites are refused because the site's security policy would block them.
- **Social links**, **regional** settings (currency, locale, timezone, mileage unit) and
  **inventory** options ("Show sold cars on the website", how many featured cars).
- **Test-drive policy:** working days, hours, slot length, minimum notice and how far
  ahead customers can book.
- **Leads:** notification email and whether customers must tick a consent box.
- **Homepage** headline, text, button label and hero image.

Leave an optional field empty to hide that feature. Changing the currency asks you to
confirm and does **not** convert prices: update them yourself. Saved changes appear on the
site straight away.

## When something goes wrong

- **"Someone else changed this":** reload and redo your change.
- **"Please sign in":** your session ended (8 hours, a password change, or your account
  was deactivated). Sign in again.
- **An error page with a reference code:** send the code and the time to the developer.
  It matches an entry in the server logs.
