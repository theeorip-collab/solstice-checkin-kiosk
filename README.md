# Solstice Events Co. — Asynchronous Check-In Kiosk

## Meridian Pivot — Day 4

An MVP check-in kiosk for **Solstice Events Co.**, rebuilt around an asynchronous badge-printing workflow using **Node.js, Express.js and RabbitMQ**.

## Project Overview

Solstice Events Co. operates a multi-day technology conference where staff scan attendee QR codes at check-in kiosks.

The original kiosk design depended on a synchronous badge-printer REST API. The printer vendor deprecated that API, requiring the service to move to an asynchronous architecture.

The Day 4 Pivot replaces the synchronous workflow with:

**Kiosk → RabbitMQ → Badge Printer → Webhook → Kiosk**

The kiosk places the attendee into a `PENDING` state while the badge is being printed. The attendee only becomes `CHECKED_IN` after the printer confirms that the badge has actually been printed.

## Technology Stack

* Node.js
* Express.js
* RabbitMQ
* amqplib
* JavaScript
* Git/GitHub

## Project Structure

```text
solstice-checkin-kiosk/
├── .gitignore
├── package.json
├── package-lock.json
├── server.js
└── printer.js
```

`node_modules/` is excluded from Git using `.gitignore`.

## Architecture

```text
Attendee scans QR code
        |
        v
Solstice Check-In Kiosk
        |
        v
Validate attendee
        |
        +---- CHECKED_IN → Reject duplicate
        |
        +---- PENDING → Reject duplicate pending request
        |
        v
Set attendee to PENDING
        |
        v
Publish print request
        |
        v
RabbitMQ
solstice.badge.print
        |
        v
Printer Service
        |
        v
Badge printed
        |
        v
POST /webhook/print-complete
        |
        v
Kiosk confirms completion
        |
        v
CHECKED_IN
```

## RabbitMQ

The application uses the following queue:

```text
solstice.badge.print
```

The kiosk publishes badge-print requests to RabbitMQ instead of waiting for the printer to respond synchronously.

The printer simulator consumes messages from the queue and acknowledges them after processing.

## Attendee State Model

The MVP uses three primary states:

```text
NOT_CHECKED_IN
       |
       v
    PENDING
       |
       v
 CHECKED_IN
```

### NOT_CHECKED_IN

The attendee has not completed check-in.

### PENDING

The check-in request has been accepted and the badge-print request has been submitted, but printing has not yet been confirmed.

### CHECKED_IN

The printer has confirmed that the badge was successfully printed.

## Duplicate-Scan Protection

The kiosk prevents duplicate badge printing.

If an attendee is already `CHECKED_IN`, a second scan is rejected.

The MVP also prevents another print request while the attendee is `PENDING`.

This protects against repeated scans while a badge is still being processed.

## Webhook

The printer simulator sends completion notifications to:

```text
POST /webhook/print-complete
```

The attendee is only changed to:

```text
CHECKED_IN
```

after the webhook confirms:

```text
status: completed
```

This ensures that the kiosk does not show a successful check-in before badge printing has actually completed.

## Out-of-Order Confirmation Test

The assignment requires the system to handle confirmations arriving out of order.

This was tested using A004 and A005.

```text
A004 → PENDING
A005 → PENDING

A005 confirmation → CHECKED_IN
A004 confirmation → CHECKED_IN
```

A005 was deliberately confirmed before A004 even though A004 was scanned first.

Both attendees were successfully processed.

This demonstrates that the asynchronous design does not depend on confirmations arriving in the same order as scans.

## Test Summary

| Test                       | Result |
| -------------------------- | ------ |
| RabbitMQ connection        | PASS   |
| Queue creation             | PASS   |
| Asynchronous print request | PASS   |
| Pending state              | PASS   |
| A001 check-in              | PASS   |
| A002 check-in              | PASS   |
| A003 check-in              | PASS   |
| Duplicate A001 scan        | PASS   |
| Print completion webhook   | PASS   |
| A004/A005 pending test     | PASS   |
| Out-of-order confirmation  | PASS   |
| Printer message processing | PASS   |
| RabbitMQ acknowledgement   | PASS   |

## How to Run

### 1. Install dependencies

```bash
npm install
```

### 2. Start RabbitMQ

RabbitMQ must be running locally.

Verify that the queue:

```text
solstice.badge.print
```

is available.

### 3. Start the kiosk

```bash
node server.js
```

Expected output:

```text
RabbitMQ connected
Queue ready: solstice.badge.print
Solstice kiosk running on http://localhost:3000
```

### 4. Start the printer simulator

Open a second terminal:

```bash
node printer.js
```

The printer simulator consumes badge-print requests from RabbitMQ and sends completion notifications to the kiosk webhook.

## API Endpoints

### Health Check

```text
GET /
```

### Check-In

```text
POST /check-in
```

Example request:

```json
{
  "attendeeId": "A001"
}
```

### Print Completion Webhook

```text
POST /webhook/print-complete
```

Example request:

```json
{
  "attendeeId": "A001",
  "status": "completed",
  "jobId": "JOB-A001"
}
```

## MVP Readiness

### Assessment / Demonstration

**READY**

The MVP successfully demonstrates the required Day 4 asynchronous architecture and test scenarios.

### Production

**NOT YET READY**

Before production deployment, the solution should add:

* Persistent database storage
* Webhook authentication/signature verification
* Strong print-job correlation
* Idempotent webhook processing
* Retry and dead-letter handling
* Failure states
* Monitoring and alerting
* HTTPS/TLS
* Secure production credentials
* Environment-based configuration

## Conclusion

The Meridian Day 4 Pivot successfully replaces the deprecated synchronous printer workflow with an asynchronous RabbitMQ-based architecture.

The MVP demonstrates:

* Asynchronous badge-print requests
* `PENDING` check-in state
* Webhook-based print confirmation
* Duplicate-scan protection
* Three-attendee processing
* Out-of-order confirmation handling
* RabbitMQ message acknowledgement

The solution is ready for **assessment and demonstration**, with additional reliability and security controls required before production deployment.
