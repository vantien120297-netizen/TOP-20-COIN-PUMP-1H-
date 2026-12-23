(() => {
  const API_BASE = 'https://top20coinpump1h.duckdns.org';
  const button = document.getElementById('notify');
  const updated = document.getElementById('updated');
  if (!button || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    if (button) button.title = 'Thiết bị hoặc trình duyệt chưa hỗ trợ Web Push.';
    return;
  }
  const setMessage = message => { if (updated) updated.textContent = message; };
  const base64UrlToBytes = value => {
    const padding = '='.repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    return Uint8Array.from([...raw].map(char => char.charCodeAt(0)));
  };
  async function syncButton() {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      button.textContent = subscription ? 'TẮT THÔNG BÁO' : 'BẬT THÔNG BÁO';
    } catch (_) {}
  }
  async function enablePush() {
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') throw new Error('Web Push yêu cầu HTTPS.');
    if (window.matchMedia('(display-mode: standalone)').matches === false && /iphone|ipad|ipod/i.test(navigator.userAgent)) {
      throw new Error('Trên iPhone, hãy thêm ứng dụng vào Màn hình chính rồi mở từ biểu tượng đó trước khi bật thông báo.');
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('Bạn chưa cấp quyền thông báo cho ứng dụng.');
    const registration = await navigator.serviceWorker.ready;
    const keyResponse = await fetch(API_BASE + '/api/push/public-key', { cache: 'no-store' });
    if (!keyResponse.ok) throw new Error('Máy chủ chưa cấu hình VAPID hoặc chưa được cập nhật V2.4.');
    const { publicKey } = await keyResponse.json();
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: base64UrlToBytes(publicKey)
      });
    }
    const response = await fetch(API_BASE + '/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: subscription.toJSON() })
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'Không đăng ký được thông báo trên máy chủ.');
    }
    button.textContent = 'TẮT THÔNG BÁO';
    setMessage('Đã bật Web Push. Máy chủ sẽ gửi cảnh báo khi xuất hiện tín hiệu PUMP mới.');
  }
  async function disablePush() {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      await fetch(API_BASE + '/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: subscription.endpoint })
      }).catch(() => {});
      await subscription.unsubscribe();
    }
    button.textContent = 'BẬT THÔNG BÁO';
    setMessage('Đã tắt thông báo trên thiết bị này.');
  }
  const cleanButton = button.cloneNode(true);
  button.replaceWith(cleanButton);
  cleanButton.addEventListener('click', async () => {
    cleanButton.disabled = true;
    try {
      const registration = await navigator.serviceWorker.ready;
      const current = await registration.pushManager.getSubscription();
      if (current) await disablePush();
      else await enablePush();
    } catch (error) {
      setMessage(error.message || 'Không bật được thông báo.');
    } finally { cleanButton.disabled = false; }
  });
  syncButton();
})();