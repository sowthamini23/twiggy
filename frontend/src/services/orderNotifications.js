const ORDER_STATUS_MESSAGES = {
  PLACED: 'Your order was placed.',
  ACCEPTED: 'The restaurant accepted your order.',
  PREPARING: 'Your food is being prepared.',
  OUT_FOR_DELIVERY: 'Your order is on the way.',
  DELIVERED: 'Your order was delivered.',
  CANCELLED: 'Your order was cancelled.',
}

export function getOrderStatusMessage(status) {
  return ORDER_STATUS_MESSAGES[status] || `Order status updated to ${String(status || 'unknown').replace(/_/g, ' ').toLowerCase()}.`
}

export function getBrowserNotificationPermission() {
  if (typeof window === 'undefined' || !window.isSecureContext || !('Notification' in window)) {
    return 'unsupported'
  }
  return window.Notification.permission
}

export function requestBrowserNotificationPermission() {
  if (getBrowserNotificationPermission() === 'unsupported') {
    return Promise.resolve('unsupported')
  }
  return window.Notification.requestPermission()
}

export function showBrowserOrderNotification(order) {
  if (getBrowserNotificationPermission() !== 'granted') return
  const orderReference = order.order_number || order.id
  try {
    new window.Notification('Twiggy order update', {
      body: `${orderReference}: ${getOrderStatusMessage(order.status)}`,
      tag: `twiggy-order-${order.id}-${order.status}`,
    })
  } catch (error) {
    console.error('Could not display browser order notification:', error)
  }
}
