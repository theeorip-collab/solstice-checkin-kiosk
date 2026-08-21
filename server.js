const express = require("express");
const amqp = require("amqplib");

const app = express();
const PORT = 3000;

app.use(express.json());

const RABBITMQ_URL = "amqp://localhost";
const PRINT_QUEUE = "solstice.badge.print";

// In-memory attendee state for the MVP
const attendees = {
  A001: { name: "Attendee One", status: "NOT_CHECKED_IN" },
  A002: { name: "Attendee Two", status: "NOT_CHECKED_IN" },
  A003: { name: "Attendee Three", status: "NOT_CHECKED_IN" },
  A004: { name: "Attendee Four", status: "NOT_CHECKED_IN" },
  A005: { name: "Attendee Five", status: "NOT_CHECKED_IN" }
};

let rabbitConnection;
let rabbitChannel;

// Health check
app.get("/", (req, res) => {
  res.json({
    service: "Solstice Check-In Kiosk",
    status: "running"
  });
});

async function startRabbitMQ() {
  rabbitConnection = await amqp.connect(RABBITMQ_URL);
  rabbitChannel = await rabbitConnection.createChannel();

  await rabbitChannel.assertQueue(PRINT_QUEUE, {
    durable: true
  });

  console.log("RabbitMQ connected");
  console.log(`Queue ready: ${PRINT_QUEUE}`);
}

// Check-in endpoint
app.post("/check-in", async (req, res) => {
  const { attendeeId } = req.body;

  const attendee = attendees[attendeeId];

  if (!attendee) {
    return res.status(404).json({
      success: false,
      message: "Attendee not found"
    });
  }

  // Duplicate-scan protection
  if (attendee.status === "CHECKED_IN") {
    return res.status(409).json({
      success: false,
      message: "Attendee is already checked in",
      attendeeId
    });
  }

  // Prevent another badge request while the first one is pending
  if (attendee.status === "PENDING") {
    return res.status(409).json({
      success: false,
      message: "Badge printing is already pending",
      attendeeId
    });
  }

  // Set state to PENDING before publishing
  attendee.status = "PENDING";

  const printRequest = {
    attendeeId,
    name: attendee.name,
    requestedAt: new Date().toISOString()
  };

  try {
    rabbitChannel.sendToQueue(
      PRINT_QUEUE,
      Buffer.from(JSON.stringify(printRequest)),
      { persistent: true }
    );

    console.log(`Print request published for ${attendeeId}`);

    res.status(202).json({
      success: true,
      attendeeId,
      status: "PENDING",
      message: "Check-in received. Waiting for badge-print confirmation."
    });
  } catch (error) {
    attendee.status = "NOT_CHECKED_IN";

    console.error("Failed to publish print request:", error.message);

    res.status(500).json({
      success: false,
      message: "Unable to submit badge-print request"
    });
  }
});

// Printer completion webhook
app.post("/webhook/print-complete", (req, res) => {
  const { attendeeId, status, jobId } = req.body;

  const attendee = attendees[attendeeId];

  if (!attendee) {
    return res.status(404).json({
      success: false,
      message: "Attendee not found"
    });
  }

  // Ignore duplicate webhook confirmations
  if (attendee.status === "CHECKED_IN") {
    return res.status(200).json({
      success: true,
      message: "Webhook already processed",
      attendeeId
    });
  }

  if (status !== "completed") {
    return res.status(400).json({
      success: false,
      message: "Print job has not completed"
    });
  }

  // Printing has actually succeeded
  attendee.status = "CHECKED_IN";

  console.log(
    `Print completed for ${attendeeId}. Job: ${jobId}`
  );

  res.json({
    success: true,
    attendeeId,
    status: "CHECKED_IN",
    message: "Badge printed and attendee checked in"
  });
});

async function startServer() {
  try {
    await startRabbitMQ();

    app.listen(PORT, () => {
      console.log(
        `Solstice kiosk running on http://localhost:${PORT}`
      );
    });
  } catch (error) {
    console.error("Failed to start:", error.message);
    process.exit(1);
  }
}

startServer();