const OFFLINE_QUEUE_KEY = 'udhaar_offline_queue';

export const getOfflineQueue = () => {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveOfflineQueue = (queue) => {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore storage quota errors
  }
};

export const enqueueOfflineAction = (action) => {
  const queue = getOfflineQueue();
  const item = {
    localId: `offline_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    ...action,
  };
  queue.push(item);
  saveOfflineQueue(queue);
  return item;
};

export const removeOfflineAction = (localId) => {
  const queue = getOfflineQueue().filter((item) => item.localId !== localId);
  saveOfflineQueue(queue);
  return queue;
};

export const clearOfflineQueue = () => {
  try {
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
  } catch {}
};

