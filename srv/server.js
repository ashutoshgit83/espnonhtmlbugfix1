const cds = require('@sap/cds');
const path = require('path');

cds.on('bootstrap', (app) => {
  const express = require('express');
  // Serve the Fiori application's static files in production
  app.use('/costbookingapp/webapp', express.static(path.join(__dirname, 'app/costbookingapp/webapp')));

  // Manual trigger endpoint: GET /api/send-reminders
  app.get('/api/send-reminders', async (req, res) => {
    const { sendBookingReminders } = require('./email-service');
    const result = await sendBookingReminders();
    res.json(result);
  });

  // AI Chat endpoint: POST /api/chat
  const bodyParser = require('express').json();
  app.post('/api/chat', bodyParser, async (req, res) => {
    try {
      const { message, history } = req.body;
      if (!message) return res.status(400).json({ error: 'Message is required' });
      const { handleChat } = require('./chat-handler');
      const result = await handleChat(message, history || []);
      res.json(result);
    } catch (err) {
      console.error('Chat error:', err);
      res.status(500).json({ error: err.message });
    }
  });
});

// Start background email reminder scheduler after server is fully up
cds.once('served', () => {
  const { startScheduler } = require('./email-service');
  startScheduler();
});

module.exports = cds.server;
