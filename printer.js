const amqp = require("amqplib");

const RABBITMQ_URL = "amqp://localhost";
const PRINT_QUEUE = "solstice.badge.print";
const WEBHOOK_URL = "http://localhost:3000/webhook/print-complete";

async function startPrinter() {
  const connection = await amqp.connect(RABBITMQ_URL);
  const channel = await connection.createChannel();

  await channel.assertQueue(PRINT_QUEUE, {
    durable: true
  });

  console.log("Badge printer connected to RabbitMQ");
  console.log(`Waiting for print requests on: ${PRINT_QUEUE}`);

  channel.consume(PRINT_QUEUE, async (message) => {
    if (!message) return;

    const printRequest = JSON.parse(message.content.toString());

    const jobId = `JOB-${Date.now()}`;

    console.log(
      `Print request received for ${printRequest.attendeeId}`
    );

    console.log(`Printing badge... Job: ${jobId}`);

    // Simulate the printer taking time to complete the job
    setTimeout(async () => {
      try {
        const response = await fetch(WEBHOOK_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            attendeeId: printRequest.attendeeId,
            status: "completed",
            jobId
          })
        });

        const result = await response.json();

        console.log("Webhook response:", result);

        // Acknowledge the RabbitMQ message only after
        // the print-completion webhook succeeds.
        if (response.ok) {
          channel.ack(message);
          console.log(
            `Print job ${jobId} completed and message acknowledged`
          );
        }
      } catch (error) {
        console.error(
          "Failed to send print completion webhook:",
          error.message
        );
      }
    }, 3000);
  });
}

startPrinter().catch((error) => {
  console.error("Printer failed to start:", error.message);
});