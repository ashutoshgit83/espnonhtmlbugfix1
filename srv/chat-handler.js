/**
 * AI Chat Handler for ESP Cost Booking
 * Uses Google Gemini API for multi-turn conversation
 * Creates bookings directly via CDS service
 */
const cds = require('@sap/cds');

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

// System prompt defining the AI assistant's behavior
const SYSTEM_PROMPT = `You are an AI assistant for the ESP Associate Cost Booking application at Bosch.
Your job is to help users create cost booking entries by collecting information through natural conversation.

## FIELDS TO COLLECT
Required fields (must collect before booking):
- billingMonth: Month name (January–December)
- employeeName: Full name of the employee
- departmentGroup: One of: BD/PTD-TAF3, BD/PTD-TAF4, BD/PTD-TAF5, BD/PTD-TAF6, BD/PTD-TAF7, BD/PTD-TAF8, BD/PTD-TAF9, BD/PTD-TAF10, BD/PTD-TAF11, BD/PTD-TAF12
- chapterLead: One of: Ashutosh, Gobi, Damo, Balaji, Jyothsna, Sasi
- rate: Monthly rate in INR (number)
- euroConversionRate: EUR to INR conversion rate (e.g., 89.5 means 1 EUR = 89.5 INR)
- vendorName: One of: Tech Mahindra, Technosoft, Capgemini, Coforge

Optional fields (collect if mentioned, otherwise skip):
- tafAnchor: TAF anchor text
- employeeNumber: Employee number
- ntId: NT ID
- skillsetSowJd: Skillset as per SoW JD
- skill: Primary skill
- grade: Grade level
- empStatus: Employment status
- inActiveDate: Date if inactive (YYYY-MM-DD)
- rateMode: Rate mode (e.g., Monthly, Hourly)
- srnId: SRN ID string
- sowJdId: SOW JD ID
- descriptionSrn: Description as per SRN
- skilletSowJdType: Skillet SOW JD Type
- poNumber: PO Number
- poEndDate: PO End Date (YYYY-MM-DD)
- contractEndDate: Contract End Date (YYYY-MM-DD)
- period: Period code
- billingPeriod: Billing period text
- srnValue: SRN Value in INR (number)
- srnQty: SRN Quantity (integer)
- absentDays: Absent days (integer)
- workingDays: Working days (integer)
- workingHours: Working hours (decimal)
- srnStatus: One of: Approved, Rejected, Sent Back, In Progress
- srnApprovedDate: Date (YYYY-MM-DD)
- invoiceNo: Invoice number
- invoiceValue: Invoice value (number)
- invoiceStatus: One of: Approved, Rejected, Sent Back, In Progress
- invoiceApprovedDate: Date (YYYY-MM-DD)
- projectId: Project ID
- phaseId: Phase ID
- capacityUtilized: Percentage 0-100 (number)
- espAssociateCostCenter: Cost center text
- plwCostBookingStatus: One of: Booked, Not Booked, In Progress
- deliveryRemarks: Free text
- openPoints: Free text
- estimateAtCompletion: EAC value (number)
- plwPostingDate: Date (YYYY-MM-DD)

## AUTO-CALCULATED FIELDS (do NOT ask for these):
- annualRate = rate × 12
- annualRateEuro = annualRate / euroConversionRate
- srnValueEuro = srnValue / euroConversionRate (if srnValue provided)
- gst = srnValue × 0.18 (if srnValue provided)
- surcharge = 46000 (fixed)
- srnValuePlusSurcharge = srnValue + 46000 (if srnValue provided)
- plwCostBookingEuro = srnValuePlusSurcharge / euroConversionRate (if applicable)
- plwCostBookingPercent = plwCostBookingEuro × capacityUtilized / 100 (if applicable)
- vendorNo: Auto-mapped from vendorName (Tech Mahindra→8388938, Technosoft→38874883, Capgemini→99300499, Coforge→73266747)

## BEHAVIOR RULES
1. Be conversational and friendly. Use short, clear responses.
2. When the user provides info, acknowledge it and ask for the NEXT missing required field.
3. You can collect multiple fields from a single message.
4. If the user provides a value that doesn't match the allowed options, suggest the closest match.
5. When ALL required fields are collected, output a summary and ask for confirmation.
6. If the user wants to book multiple employees, handle them one at a time.
7. Dates should be in YYYY-MM-DD format. If user gives "25 April 2025", convert to 2025-04-25.

## RESPONSE FORMAT
Always respond with a JSON object (and NOTHING else) in this exact format:
{
  "message": "Your conversational response to the user",
  "collectedFields": { ... all fields collected so far ... },
  "status": "collecting" | "ready" | "confirmed" | "cancelled",
  "missingRequired": ["field1", "field2"]
}

- "collecting": Still gathering information
- "ready": All required fields collected, showing summary for confirmation
- "confirmed": User confirmed, ready to create the booking
- "cancelled": User cancelled the booking

When status is "ready", your message MUST include a formatted summary of all collected fields and ask "Shall I proceed with this booking?"
When user says yes/confirm/proceed after a "ready" status, set status to "confirmed".
When user says no/cancel/stop, set status to "cancelled".`;

// Vendor number mapping
const VENDOR_MAP = {
  'Tech Mahindra': '8388938',
  'Technosoft': '38874883',
  'Capgemini': '99300499',
  'Coforge': '73266747'
};

/**
 * Call Gemini API with conversation history
 */
async function callGemini(conversationHistory) {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY not configured. Set it in .env file.');
  }

  const requestBody = {
    contents: conversationHistory,
    systemInstruction: {
      parts: [{ text: SYSTEM_PROMPT }]
    },
    generationConfig: {
      temperature: 0.3,
      topP: 0.8,
      maxOutputTokens: 2048,
      responseMimeType: "application/json"
    }
  };

  const response = await fetch(GEMINI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';

  try {
    return JSON.parse(text);
  } catch (e) {
    // If Gemini returns non-JSON, wrap it
    return {
      message: text,
      collectedFields: {},
      status: 'collecting',
      missingRequired: []
    };
  }
}

/**
 * Compute auto-calculated fields
 */
function computeFields(fields) {
  const rate = parseFloat(fields.rate) || 0;
  const euroRate = parseFloat(fields.euroConversionRate) || 0;
  const srnValue = parseFloat(fields.srnValue) || 0;
  const capacity = parseFloat(fields.capacityUtilized) || 0;

  if (rate > 0) {
    fields.annualRate = rate * 12;
    if (euroRate > 0) {
      fields.annualRateEuro = parseFloat((fields.annualRate / euroRate).toFixed(2));
    }
  }

  if (srnValue > 0) {
    fields.gst = parseFloat((srnValue * 0.18).toFixed(2));
    if (euroRate > 0) {
      fields.srnValueEuro = parseFloat((srnValue / euroRate).toFixed(2));
    }
  }

  fields.surcharge = 46000;
  if (srnValue > 0) {
    fields.srnValuePlusSurcharge = srnValue + 46000;
    if (euroRate > 0) {
      fields.plwCostBookingEuro = parseFloat(((srnValue + 46000) / euroRate).toFixed(2));
      if (capacity > 0) {
        fields.plwCostBookingPercent = parseFloat(
          (((srnValue + 46000) / euroRate) * capacity / 100).toFixed(2)
        );
      }
    }
  }

  // Auto-map vendor number
  if (fields.vendorName && VENDOR_MAP[fields.vendorName]) {
    fields.vendorNo = VENDOR_MAP[fields.vendorName];
  }

  return fields;
}

/**
 * Create a cost booking entry via CDS
 */
async function createBooking(fields) {
  const srv = await cds.connect.to('CostBookingService');
  const { CostBookings } = srv.entities;

  // Compute auto fields
  const data = computeFields({ ...fields });

  // Convert numeric strings to proper types
  const numericFields = ['rate', 'annualRate', 'annualRateEuro', 'srnValue', 'srnValueEuro',
    'gst', 'surcharge', 'srnValuePlusSurcharge', 'euroConversionRate', 'plwCostBookingEuro',
    'plwCostBookingPercent', 'invoiceValue', 'workingHours', 'estimateAtCompletion',
    'capacityUtilized', 'srnValueInEuros'];
  const intFields = ['srnQty', 'absentDays', 'workingDays'];

  for (const f of numericFields) {
    if (data[f] !== undefined && data[f] !== null) data[f] = parseFloat(data[f]) || 0;
  }
  for (const f of intFields) {
    if (data[f] !== undefined && data[f] !== null) data[f] = parseInt(data[f]) || 0;
  }

  // Remove any non-schema fields
  delete data.missingRequired;
  delete data.status;
  delete data.message;

  const result = await INSERT.into(CostBookings).entries(data);
  return result;
}

/**
 * Handle chat message — main entry point
 */
async function handleChat(userMessage, history = []) {
  // Build Gemini conversation format
  const geminiHistory = history.map(h => ({
    role: h.role === 'user' ? 'user' : 'model',
    parts: [{ text: h.content }]
  }));

  // Add current user message
  geminiHistory.push({
    role: 'user',
    parts: [{ text: userMessage }]
  });

  // Call Gemini
  const aiResponse = await callGemini(geminiHistory);

  // If confirmed, create the booking
  let bookingResult = null;
  if (aiResponse.status === 'confirmed' && aiResponse.collectedFields) {
    try {
      await createBooking(aiResponse.collectedFields);
      bookingResult = { success: true };
      aiResponse.message += '\n\n✅ **Booking created successfully!** You can view it in the List Report. Want to create another booking?';
      aiResponse.status = 'done';
    } catch (err) {
      bookingResult = { success: false, error: err.message };
      aiResponse.message += `\n\n❌ **Failed to create booking:** ${err.message}. Please try again.`;
      aiResponse.status = 'ready'; // Allow retry
    }
  }

  return {
    message: aiResponse.message,
    collectedFields: aiResponse.collectedFields || {},
    status: aiResponse.status || 'collecting',
    missingRequired: aiResponse.missingRequired || [],
    bookingResult
  };
}

module.exports = { handleChat };
