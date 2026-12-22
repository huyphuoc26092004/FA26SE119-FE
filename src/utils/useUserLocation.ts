import { useCallback, useState } from 'react';
import { nearestLocation, type VnLocation } from './vnLocation';

export type UserLocationState =
  | { status: 'idle' }
  | { status: 'asking' }
  | { status: 'ready'; lat: number; lng: number; near?: VnLocation }
  | { status: 'denied' | 'unsupported' | 'error'; message: string };

const CACHE_KEY = 'ccv-user-location-v1';
const MAX_AGE_MS = 10 * 60_000;

function cached(): UserLocationState {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return { status: 'idle' };
    const { lat, lng, timestamp } = JSON.parse(raw) as { lat: number; lng: number; timestamp?: number };
    if (Number.isFinite(lat) && Number.isFinite(lng) && timestamp != null && Date.now() - timestamp < MAX_AGE_MS) return { status: 'ready', lat, lng, near: nearestLocation({ lat, lng }) };
  } catch {
    /* ignore */
  }
  return { status: 'idle' };
}

/**
 * Xin vị trí người dùng qua Geolocation API của trình duyệt (không cần thư viện ngoài, không gửi lên máy chủ).
 * Toạ độ chỉ giữ trong sessionStorage của tab để không hỏi lại mỗi lần đổi trang.
 */
export function useUserLocation() {
  const [state, setState] = useState<UserLocationState>(cached);

  const request = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setState({ status: 'unsupported', message: 'Trình duyệt không hỗ trợ lấy vị trí.' });
      return;
    }
    setState({ status: 'asking' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ lat, lng, timestamp: pos.timestamp }));
        } catch {
          /* ignore */
        }
        setState({ status: 'ready', lat, lng, near: nearestLocation({ lat, lng }) });
      },
      (err) => setState(err.code === err.PERMISSION_DENIED
        ? { status: 'denied', message: 'Bạn đã chặn quyền vị trí. Hãy cho phép trong cài đặt trình duyệt rồi thử lại.' }
        : { status: 'error', message: 'Không lấy được vị trí. Vui lòng thử lại.' }),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: MAX_AGE_MS },
    );
  }, []);

  return { state, request };
}
