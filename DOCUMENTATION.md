# ESP Associate Cost Booking — Project Documentation

## 1. Project Overview

| Item | Details |
|------|---------|
| **Application Name** | ESP Associate Cost Booking |
| **Technology Stack** | SAP CAP (Node.js) + SAP Fiori Elements V4 (SAPUI5) |
| **Database** | SAP HANA Cloud (Production/Hybrid) / SQLite (Development) |
| **Authentication** | SAP XSUAA with chapter-lead row-level isolation |
| **UI Framework** | SAPUI5 1.147.1, Fiori Elements List Report + Object Page |
| **Deployment** | SAP BTP Cloud Foundry via MTA |

### Purpose
Manages external service provider (ESP) associate cost bookings across departments. Tracks billing, SRN management, vendor information, PLW cost booking, and provides analytics dashboards with drill-down capabilities.

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────┐
│                   SAP BTP Cloud Foundry              │
│                                                      │
│  ┌──────────┐   ┌──────────────┐   ┌──────────────┐ │
│  │App Router │──▶│  CAP Service  │──▶│  HANA Cloud  │ │
│  │ (XSUAA)  │   │  (Node.js)   │   │  (HDI)       │ │
│  └──────────┘   └──────────────┘   └──────────────┘ │
│       │              │                               │
│       │         ┌────┴────┐                          │
│       │         │ Email   │                          │
│       │         │ Service │                          │
│       │         │(SMTP)   │                          │
│       │         └─────────┘                          │
│  ┌────┴─────────────────────────┐                    │
│  │       Fiori Elements UI       │                    │
│  │  • List Report + Object Page  │                    │
│  │  • Analytics (3 Donut Charts) │                    │
│  │  • Excel Upload               │                    │
│  └───────────────────────────────┘                    │
└─────────────────────────────────────────────────────┘
```

### Project Structure
```
esp-cost-booking/
├── app/
│   ├── costbookingapp/
│   │   └── webapp/
│   │       ├── index.html              # Main Fiori Elements app
│   │       ├── analytics.html          # Analytics dashboard (3 donut charts)
│   │       ├── upload.html             # Excel bulk upload
│   │       ├── Component.js            # UI5 Component
│   │       ├── manifest.json           # App descriptor
│   │       └── ext/
│   │           ├── SrnIdLink.fragment.xml   # Custom SRN link column
│   │           ├── SrnIdField.fragment.xml  # Custom SRN field (Object Page)
│   │           ├── BackHandler.js           # Back navigation handler
│   │           ├── AnalyticsNav.js          # Analytics page navigation
│   │           ├── UploadNav.js             # Upload page navigation
│   │           └── ExternalLinkHandler.js   # External links in new tab
│   └── router/
│       ├── package.json                # App Router dependencies
│       └── xs-app.json                 # App Router routes
├── db/
│   ├── schema.cds                      # Data model
│   └── data/                           # Seed CSV data
│       ├── esp.costbooking-Departments.csv
│       ├── esp.costbooking-ChapterLeads.csv
│       ├── esp.costbooking-SrnStatuses.csv
│       ├── esp.costbooking-InvoiceStatuses.csv
│       ├── esp.costbooking-PlwCostBookingStatuses.csv
│       ├── esp.costbooking-BillingMonths.csv
│       ├── esp.costbooking-Periods.csv
│       └── esp.costbooking-Vendors.csv
├── srv/
│   ├── service.cds                     # Service definition
│   ├── service.js                      # Service handlers (business logic)
│   ├── annotations.cds                 # UI annotations
│   ├── server.js                       # Custom server (static files + email scheduler)
│   └── email-service.js                # Background email reminder service
├── xs-security.json                    # XSUAA configuration
├── mta.yaml                            # MTA deployment descriptor
├── package.json                        # Dependencies & CDS profiles
├── .cdsrc.json                         # Dev mock users
├── .env.sample                         # SMTP config template
└── README.md
```

---

## 3. Data Model (`db/schema.cds`)

### Main Entity: CostBookings

| Field | Type | Description | Auto-Computed |
|-------|------|-------------|:---:|
| ID | UUID | Primary key (auto-generated) | ✅ |
| billingMonth | String(20) | Billing month (Jan–Dec dropdown) | |
| employeeName | String(150) | Employee full name | |
| departmentGroup | String(20) | Department (BD/PTD-TAF3..TAF12) | |
| chapterLead | String(50) | Chapter lead name | |
| tafAnchor | String(100) | TAF Anchor | |
| employeeNumber | String(20) | Employee number | |
| ntId | String(50) | NT ID | |
| skillsetSowJd | String(200) | Skillset as per SoW JD | |
| skill | String(100) | Skill | |
| grade | String(20) | Grade | |
| empStatus | String(20) | Employee status | |
| inActiveDate | Date | In-active date | |
| rateMode | String(20) | Rate mode | |
| rate | Decimal(15,2) | Monthly rate (INR) | |
| annualRate | Decimal(15,2) | Annual rate = rate × 12 | ✅ |
| annualRateEuro | Decimal(15,2) | Annual rate in EUR | ✅ |
| srnId | String(50) | SRN ID (clickable link) | |
| sowJdId | String(50) | SOW JD ID | |
| descriptionSrn | String(500) | Description as per SRN | |
| skilletSowJdType | String(100) | Skillet SOW JD type | |
| vendorNo | String(20) | Vendor number | ✅ |
| vendorName | String(150) | Vendor name (dropdown) | |
| poNumber | String(30) | PO number | |
| poEndDate | Date | PO end date | |
| contractEndDate | Date | Contract end date | |
| period | String(20) | Period (01–12 dropdown) | |
| billingPeriod | String(20) | Billing period | |
| srnValue | Decimal(15,2) | SRN value (INR) | |
| srnValueEuro | Decimal(15,2) | SRN value in EUR | ✅ |
| srnQty | Integer | SRN quantity | |
| absentDays | Integer | Absent days | |
| workingDays | Integer | Working days | |
| workingHours | Decimal(10,2) | Working hours | |
| gst | Decimal(15,2) | GST = srnValue × 18% | ✅ |
| srnStatus | String(20) | SRN status (dropdown, default: In Progress) | |
| srnApprovedDate | Date | SRN approved date | |
| invoiceNo | String(50) | Invoice number | |
| invoiceValue | Decimal(15,2) | Invoice value | |
| invoiceStatus | String(20) | Invoice status (dropdown, default: In Progress) | |
| invoiceApprovedDate | Date | Invoice approved date | |
| surcharge | Decimal(15,2) | Fixed surcharge = 46,000 (read-only) | ✅ |
| srnValuePlusSurcharge | Decimal(15,2) | SRN value + surcharge (read-only) | ✅ |
| euroConversionRate | Decimal(10,4) | EUR conversion rate (1 EUR = X INR) | |
| plwCostBookingEuro | Decimal(15,2) | PLW cost booking in EUR | ✅ |
| projectId | String(50) | Project ID | |
| phaseId | String(50) | Phase ID | |
| capacityUtilized | Decimal(5,2) | Capacity utilized (%) | |
| plwCostBookingPercent | Decimal(15,2) | PLW cost booking as per % | ✅ |
| espAssociateCostCenter | String(100) | ESP associate cost center | |
| plwCostBookingStatus | String(20) | PLW booking status (dropdown, default: In Progress) | |
| deliveryRemarks | String(500) | Delivery remarks | |
| openPoints | String(500) | Open points | |
| estimateAtCompletion | Decimal(15,2) | Estimate at completion (EAC) | |
| plwPostingDate | Date | PLW posting date | |
| srnValueInEuros | Decimal(15,2) | SRN value in Euros (final) | ✅ |

### Value Help Entities (Code Lists)

| Entity | Values |
|--------|--------|
| Departments | BD/PTD-TAF3, TAF4, TAF5, TAF6, TAF7, TAF8, TAF9, TAF10, TAF11, TAF12 |
| ChapterLeads | Ashutosh, Gobi, Damo, Balaji, Jyothsna, Sasi (with email field) |
| SrnStatuses | Approved, Rejected, Sent Back, In Progress |
| InvoiceStatuses | Yet To Arrive, Not Approved, Approved, In Progress |
| PlwCostBookingStatuses | Booked, Not Booked, In Progress |
| BillingMonths | January through December |
| Periods | 01 through 12 |
| Vendors | Tech Mahindra (8388938), Technosoft (38874883), Capgemini (99300499), Coforge (73266747) |

---

## 4. Service Layer

### Service Definition (`srv/service.cds`)

```
CostBookingService (path: /odata/v4/cost-booking)
├── CostBookings          @odata.draft.enabled  (CRUD + row-level security)
│   └── action copyBooking() returns CostBookings
├── action uploadBatch(records: array) returns String
├── Departments           @readonly
├── ChapterLeads          @readonly
├── SrnStatuses           @readonly
├── InvoiceStatuses       @readonly
├── PlwCostBookingStatuses @readonly
├── BillingMonths         @readonly
├── Periods               @readonly
└── Vendors               @readonly
```

### Business Logic (`srv/service.js`)

#### Auto-Computed Fields (SideEffects)
| Trigger Field | Computed Fields |
|--------------|-----------------|
| `rate` | `annualRate` = rate × 12, `annualRateEuro` |
| `euroConversionRate` | `annualRateEuro`, `srnValueEuro`, `plwCostBookingEuro`, `plwCostBookingPercent`, `srnValueInEuros` |
| `srnValue` | `gst` (18%), `srnValueEuro`, `srnValuePlusSurcharge`, `plwCostBookingEuro`, `plwCostBookingPercent`, `srnValueInEuros` |
| `capacityUtilized` | `plwCostBookingPercent` |
| `vendorName` | `vendorNo` (auto-mapped from Vendors table) |

#### Currency Conversion Formula
```
EUR = INR / euroConversionRate
(euroConversionRate = 1 EUR = X INR, e.g., 90)
```

#### Validation on Save
- If `rate`, `annualRate`, or `srnValue` is provided, `euroConversionRate` is **required** — error if missing

#### Copy Booking Action
- Works on both active and draft records
- Copies all business data to a new draft
- Resets all statuses to "In Progress"
- Navigates to Object Page for editing

#### Bulk Upload Action (`uploadBatch`)
- Accepts array of records from Excel
- Per-row validation: Employee Name, Chapter Lead, Department, Euro Conversion Rate
- Auto-computes derived fields
- Auto-resolves vendor number
- Returns per-row success/error details

---

## 5. Frontend

### 5.1 List Report Page

**Filter Bar (Selection Fields):**
- Department Group (dropdown)
- Chapter Lead (dropdown)
- ESP Associate Cost Center
- Employee Name
- Billing Month (dropdown)
- SRN Status (dropdown)
- PLW Cost Booking Status (dropdown)

**Table Columns:**
Billing Month, Employee Name, Department Group, SRN ID (clickable link), Chapter Lead, Employee Number, Skill, Grade, and more...

**Actions:**
| Button | Function |
|--------|----------|
| **Copy** | Copy selected row to new draft |
| **Create** | Create new cost booking |
| **Delete** | Delete selected rows |
| **📊 Analytics** | Navigate to analytics dashboard |
| **📤 Upload Excel** | Navigate to Excel upload page |

### 5.2 Object Page

**Header:** Employee Name, SRN ID, Billing Month, Department Group, Chapter Lead, PLW Cost Booking Status

**Sections (Tabs):**

| Tab | Fields |
|-----|--------|
| Employee Information | Employee Details + Skill & Grade |
| Rate & Annual Cost | Rate Mode, Rate, Annual Rate, Annual Rate (EUR), Euro Conversion Rate, OANDA Converter Link |
| SRN & SOW Details | SRN ID, SOW JD ID, Description, Type + Vendor & PO |
| Billing & Working | Billing details + Working days/hours + GST |
| Invoice & Surcharge | Invoice details + Surcharge (read-only) + EUR conversions |
| PLW Cost Booking | Project ID, Phase, Capacity %, PLW details + Delivery remarks |

**Special Features:**
- **← Back to List** button in header
- **OANDA EUR→INR link** in Rate section (opens in new tab)
- **SRN ID link** opens https://enrico-digital.bosch.tech/sowjd-srn in new tab

### 5.3 Analytics Dashboard (`analytics.html`)

Three interactive donut charts with drill-down:

| Chart | Segments | Drill-Down |
|-------|----------|------------|
| **PLW Booking Status by Dept** | Dept + Status (Booked/Not Booked/In Progress) | Table popup with employee details |
| **SRN Status by Dept** | Dept + SRN Status (Approved/Rejected/Sent Back/In Progress) | Table popup with SRN ID as clickable link |
| **Under-Utilized Associates** | Utilization bands: 0%, 1-25%, 26-50%, 51-75%, 76-99% | Table popup with Capacity %, Skill |

**Drill-down:** Click any chart segment → popup shows filtered records in a table with Close button.

### 5.4 Excel Upload (`upload.html`)

**Workflow:**
1. **Download Template** → Excel with all 47 column headers
2. **Upload filled Excel** → Parses with SheetJS, shows preview table
3. **Upload to System** → Bulk creates records with validation
4. **Per-row results** → ✅ Success (green) / ❌ Failed (red) with error details on each row
5. **Download Error Report** → Export failed rows to Excel
6. **Auto-redirect** → Navigates to List Report on success

**Validations on Upload:**
- Employee Name required
- Chapter Lead required (must be valid: Ashutosh/Gobi/Damo/Balaji/Jyothsna/Sasi)
- Department Group must be valid (BD/PTD-TAF3..TAF12)
- Euro Conversion Rate required when Rate/SRN Value is provided

---

## 6. Security (XSUAA)

### Configuration (`xs-security.json`)

**Roles:**

| Role | Access |
|------|--------|
| **Admin** | Full access to all records across all departments |
| **ChapterLeadAshutosh** | Only sees records where `chapterLead = 'Ashutosh'` |
| **ChapterLeadGobi** | Only sees records where `chapterLead = 'Gobi'` |
| **ChapterLeadDamo** | Only sees records where `chapterLead = 'Damo'` |
| **ChapterLeadBalaji** | Only sees records where `chapterLead = 'Balaji'` |
| **ChapterLeadJyothsna** | Only sees records where `chapterLead = 'Jyothsna'` |
| **ChapterLeadSasi** | Only sees records where `chapterLead = 'Sasi'` |

**Row-Level Security:**
- Each role template has a `chapterLead` attribute
- The service handler applies a `WHERE chapterLead = $user.chapterLead` filter on READ
- Admin role bypasses the filter

### Role Collections

| Collection | Assign To |
|-----------|-----------|
| ESP_Admin | Admin users |
| ESP_ChapterLead_Ashutosh | Ashutosh's account |
| ESP_ChapterLead_Gobi | Gobi's account |
| ... | ... |

### Development Mock Users (`.cdsrc.json`)

| User | Password | Role |
|------|----------|------|
| admin | admin | Admin (sees all) |
| ashutosh | pass | ChapterLeadUser (sees only Ashutosh) |
| gobi | pass | ChapterLeadUser (sees only Gobi) |
| damo | pass | ChapterLeadUser |
| balaji | pass | ChapterLeadUser |
| jyothsna | pass | ChapterLeadUser |
| sasi | pass | ChapterLeadUser |

---

## 7. Background Email Service

### Configuration (`.env`)
```bash
SMTP_HOST=smtp.office365.com
SMTP_PORT=587
SMTP_USER=your-email@bosch.com
SMTP_PASSWORD=your-password
SMTP_FROM=your-email@bosch.com
REMINDER_INTERVAL_HOURS=24
```

### Behavior
- **Auto-start:** 30 seconds after server startup
- **Schedule:** Every 24 hours (configurable)
- **Manual trigger:** `GET /api/send-reminders`
- **Check:** Finds all records where `plwCostBookingStatus ≠ 'Booked'`
- **Groups by:** Chapter Lead
- **Sends to:** Chapter lead's email from ChapterLeads entity

### Email Content
```
Subject: Reminder: 3 Cost Booking(s) Not Yet Booked - Action Required

Dear Ashutosh,

This is an automated reminder that 3 cost booking(s) under your chapter
are not yet in "Booked" status:

──────────────────────────────────────
1. Employee: Ravi Kumar
   Department: BD/PTD-TAF3
   SRN ID: SRN-001
   SRN Status: Approved
   Booking Status: Not Booked
──────────────────────────────────────
...

Please take the necessary action to complete the booking process.

Regards,
ESP Cost Booking System
```

---

## 8. Deployment

### Database Profiles (`package.json`)

| Profile | Database | Auth | Command |
|---------|----------|------|---------|
| `[development]` | SQLite in-memory | dummy/mocked | `cds watch` |
| `[hybrid]` | HANA Cloud | dummy | `cds watch --profile hybrid` |
| `[production]` | HANA Cloud | XSUAA | Deployed via MTA |

### MTA Deployment (`mta.yaml`)

**Modules:**
| Module | Type | Description |
|--------|------|-------------|
| esp-cost-booking-router | approuter.nodejs | App Router with XSUAA auth |
| esp-cost-booking-srv | nodejs | CAP service |
| esp-cost-booking-db-deployer | hdb | HANA schema deployer |

**Resources:**
| Resource | Service | Plan |
|----------|---------|------|
| esp-cost-booking-db | hana | hdi-shared |
| esp-cost-booking-xsuaa | xsuaa | application |

### Deploy Commands
```bash
# 1. Login to Cloud Foundry
cf login -a <API_ENDPOINT> -u <USER> -p <PASSWORD>
cf target -o <ORG> -s <SPACE>

# 2. Build
cds build --production
cd gen/srv && rm -rf node_modules && npm install --production && cd ../..
mkdir -p gen/srv/app/costbookingapp
cp -r app/costbookingapp/webapp gen/srv/app/costbookingapp/
mbt build

# 3. Deploy
cf deploy mta_archives/esp-cost-booking_1.0.0.mtar

# 4. Assign roles in BTP Cockpit
# Subaccount → Role Collections → Assign users to ESP_Admin / ESP_ChapterLead_* collections
```

### Hybrid Local Testing
```bash
# Create HDI container
cf create-service hana hdi-shared esp-cost-booking-db

# Bind locally
cds bind -2 esp-cost-booking-db

# Run against remote HANA
cds watch --profile hybrid
```

---

## 9. API Reference

### OData V4 Endpoints

**Base URL:** `/odata/v4/cost-booking/`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/CostBookings` | List all bookings |
| GET | `/CostBookings({ID})` | Get single booking |
| POST | `/CostBookings` | Create new draft |
| PATCH | `/CostBookings({ID})` | Update draft |
| DELETE | `/CostBookings({ID})` | Delete booking |
| POST | `/CostBookings({ID})/CostBookingService.draftActivate` | Activate draft |
| POST | `/CostBookings({ID})/CostBookingService.copyBooking` | Copy booking |
| POST | `/uploadBatch` | Bulk upload records |
| GET | `/Departments` | List departments |
| GET | `/ChapterLeads` | List chapter leads |
| GET | `/SrnStatuses` | List SRN statuses |
| GET | `/InvoiceStatuses` | List invoice statuses |
| GET | `/PlwCostBookingStatuses` | List booking statuses |
| GET | `/BillingMonths` | List months |
| GET | `/Periods` | List periods |
| GET | `/Vendors` | List vendors |

### Custom Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/send-reminders` | Trigger email reminders manually |

---

## 10. External Links

| Feature | URL | Opens In |
|---------|-----|----------|
| SRN ID Link | https://enrico-digital.bosch.tech/sowjd-srn | New tab |
| OANDA EUR→INR | https://www.oanda.com/currency-converter/en/?from=EUR&to=INR&amount=1 | New tab |

---

## 11. Running Locally

```bash
# 1. Install dependencies
npm install

# 2. Start development server (SQLite in-memory)
cds watch

# 3. Access the application
# List Report:  http://localhost:4004/esp.costbooking.costbookingapp/index.html
# Analytics:    http://localhost:4004/esp.costbooking.costbookingapp/analytics.html
# Upload:       http://localhost:4004/esp.costbooking.costbookingapp/upload.html
# OData:        http://localhost:4004/odata/v4/cost-booking/
```

---

## 12. Future Enhancements (Planned)

- [ ] SAP AI Core integration — Chat assistant for natural language queries
- [ ] SAP AI Core integration — Anomaly detection for unusual bookings
- [ ] SAP AI Core integration — Intelligent auto-fill suggestions
- [ ] Microsoft Graph API — OAuth2 email (replacing SMTP basic auth)
- [ ] Dashboard KPI tiles on List Report header
- [ ] Export List Report to PDF
