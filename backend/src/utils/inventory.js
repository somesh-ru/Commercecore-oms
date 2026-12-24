const Product = require('../models/Product');
const InventoryTransaction = require('../models/InventoryTransaction');

/**
 * Atomically deducts stock for every item in an order request.
 * Prevents overselling without requiring replica-set multi-document transactions:
 * if any single item fails the stock >= qty conditional update, all previously
 * deducted items are atomically restored.
 */
async function reserveStockForItems(items) {
  const deducted = [];

  for (const item of items) {
    const updated = await Product.findOneAndUpdate(
      {
        _id: item.product,
        isActive: true,
        stock: { $gte: item.quantity },
      },
      {
        $inc: {
          stock: -item.quantity,
          soldCount: item.quantity,
        },
      },
      { new: true }
    );

    if (!updated) {
      // Roll back everything already reserved in this batch
      await rollbackReservedStock(deducted);

      const current = await Product.findById(item.product);
      const name = current ? current.name : item.name || 'Requested product';
      const err = new Error(
        !current || !current.isActive
          ? `${name} is no longer available.`
          : current.stock === 0
            ? `${name} is currently out of stock.`
            : `Insufficient stock for ${name}. Only ${current.stock} left in stock.`
      );
      err.statusCode = 409;
      throw err;
    }

    deducted.push({
      product: updated._id,
      productName: updated.name,
      sku: updated.sku,
      quantity: item.quantity,
      previousStock: updated.stock + item.quantity,
      newStock: updated.stock,
    });
  }

  return deducted;
}

async function rollbackReservedStock(deducted) {
  for (const entry of deducted) {
    await Product.findByIdAndUpdate(entry.product, {
      $inc: {
        stock: entry.quantity,
        soldCount: -entry.quantity,
      },
    });
  }
}

async function recordOrderDeductionTransactions(deducted, order, userId) {
  if (!deducted.length) return [];
  const docs = deducted.map((entry) => ({
    product: entry.product,
    productName: entry.productName,
    sku: entry.sku,
    type: 'order_deduction',
    quantityChange: -entry.quantity,
    previousStock: entry.previousStock,
    newStock: entry.newStock,
    referenceOrder: order._id,
    referenceOrderNumber: order.orderNumber,
    reason: `Automatic stock deduction for order ${order.orderNumber}`,
    performedBy: userId || null,
  }));
  return InventoryTransaction.insertMany(docs);
}

async function restoreStockForCancelledOrder(order, userId) {
  const txns = [];
  for (const item of order.items) {
    const updated = await Product.findByIdAndUpdate(
      item.product,
      {
        $inc: {
          stock: item.quantity,
          soldCount: -item.quantity,
        },
      },
      { new: true }
    );

    if (updated) {
      // Ensure soldCount doesn't go below 0
      if (updated.soldCount < 0) {
        updated.soldCount = 0;
        await updated.save();
      }
      const prev = updated.stock - item.quantity;
      txns.push({
        product: updated._id,
        productName: updated.name,
        sku: updated.sku,
        type: 'order_cancellation_restore',
        quantityChange: item.quantity,
        previousStock: Math.max(0, prev),
        newStock: updated.stock,
        referenceOrder: order._id,
        referenceOrderNumber: order.orderNumber,
        reason: `Stock restored after cancellation of order ${order.orderNumber}`,
        performedBy: userId || null,
      });
    }
  }

  if (txns.length) {
    await InventoryTransaction.insertMany(txns);
  }
  return txns;
}

module.exports = {
  reserveStockForItems,
  rollbackReservedStock,
  recordOrderDeductionTransactions,
  restoreStockForCancelledOrder,
};
