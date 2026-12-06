const mongoose = require('mongoose');

const disputeSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
    },
    transaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
    customerName: {
      type: String,
      trim: true,
      default: '',
    },
    amount: {
      type: Number,
      default: 0,
    },
    reason: {
      type: String,
      enum: ['incorrect_amount', 'already_paid', 'unknown_entry', 'wrong_item', 'other'],
      default: 'incorrect_amount',
    },
    description: {
      type: String,
      required: [true, 'Please describe the issue'],
      trim: true,
    },
    evidenceUrl: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['open', 'under_review', 'resolved_adjusted', 'resolved_rejected'],
      default: 'open',
    },
    resolutionNote: {
      type: String,
      trim: true,
      default: '',
    },
    adjustmentAmount: {
      type: Number,
      default: 0,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

disputeSchema.index({ owner: 1, status: 1, createdAt: -1 });
disputeSchema.index({ customer: 1, createdAt: -1 });

module.exports = mongoose.model('Dispute', disputeSchema);

