// Test script to verify invoice HTML generation without estimate
import invoicesRouter from './backend/src/routes/invoices.js';
import express from 'express';
import path from 'path';

const app = express();
app.set('DATA_DIR', path.join(process.cwd(), 'backend', 'data'));

const router = invoicesRouter(app);

// Mock a simple invoice without estimateId
const testInvoice = {
  id: 999,
  number: 'TEST-001',
  date: '2025-09-25',
  status: 'Draft',
  clientId: 1,
  items: [
    {
      id: 1,
      description: 'Test Item',
      qty: 1,
      price: 100,
      total: 100
    }
  ],
  // No estimateId - this should not cause "Estimate not found" error
};

console.log('Testing invoice without estimate...');
console.log('Invoice:', testInvoice);