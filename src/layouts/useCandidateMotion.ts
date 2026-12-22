import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import './candidateMotion.css';

/**
 * Hiệu ứng chuyển động nhẹ cho toàn bộ trang ứng viên, gắn một lần ở CandidateLayout
 * để không phải sửa từng trang:
 * - Đổi trang: vùng nội dung mờ dần vào.
 * - Các khối lớn của trang (tiêu đề, từng phần) trượt lên nối tiếp nhau, kể cả khi dữ liệu
 *   tải xong mới hiện (theo dõi bằng MutationObserver).
 * - Danh sách (li, hàng bảng) hiện lần lượt khi có từ 2 mục trở lên được thêm cùng lúc,
 *   nên gõ phím thêm từng dòng trong bản xem trước CV không bị nháy.
 * - Khối nằm dưới màn hình chỉ chạy khi cuộn tới (IntersectionObserver).
 * Chỉ dùng opacity + translate/scale, tắt hẳn khi người dùng bật giảm chuyển động.
 */

const MAIN_ID = 'workspace-main';
const ITEM_SELECTOR = ':scope li, :scope tbody > tr, :scope [role="row"], :scope [role="listitem"]';
const SKIP_SELECTOR =
  '[aria-modal], [role="dialog"], [contenteditable], [data-motion-skip], .jd-item, .jd-rise, .auth-rise';
const BLOCK_STEP = 70;
const BLOCK_MAX_DELAY = 420;
const ITEM_STEP = 40;
const ITEM_MAX_DELAY = 480;
const MAX_ITEMS_PER_BATCH = 40;

type Kind = 'block' | 'item';

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useCandidateMotion() {
  const { pathname } = useLocation();

  // Đánh dấu vùng ứng viên để CSS (hộp thoại, nút bấm) chỉ áp dụng cho role này.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.motionArea = 'candidate';
    return () => {
      if (root.dataset.motionArea === 'candidate') delete root.dataset.motionArea;
    };
  }, []);

  // Đổi trang: vùng nội dung mờ dần vào (chỉ opacity để không ảnh hưởng hộp thoại position: fixed).
  useEffect(() => {
    const main = document.getElementById(MAIN_ID);
    if (!main || prefersReducedMotion() || typeof main.animate !== 'function') return;
    const animation = main.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 260,
      easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
    });
    return () => animation.cancel();
  }, [pathname]);

  useEffect(() => {
    const main = document.getElementById(MAIN_ID);
    if (!main || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return;

    const seen = new WeakSet<Element>();
    const kinds = new WeakMap<Element, Kind>();
    const timers = new Set<number>();

    const finish = (el: HTMLElement) => {
      delete el.dataset.m;
      el.style.removeProperty('--m-delay');
    };

    const play = (el: HTMLElement, delay: number) => {
      el.style.setProperty('--m-delay', `${delay}ms`);
      el.dataset.m = kinds.get(el) === 'item' ? 'item' : 'block';
      const onEnd = (event: AnimationEvent) => {
        if (event.target !== el) return;
        el.removeEventListener('animationend', onEnd);
        finish(el);
      };
      el.addEventListener('animationend', onEnd);
      // Phòng khi animationend không bắn (tab ẩn, phần tử bị ẩn giữa chừng).
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        el.removeEventListener('animationend', onEnd);
        finish(el);
      }, delay + 1200);
      timers.add(timer);
    };

    const io = new IntersectionObserver(
      (entries) => {
        let block = 0;
        let item = 0;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          io.unobserve(el);
          if (kinds.get(el) === 'item') {
            play(el, Math.min(item * ITEM_STEP, ITEM_MAX_DELAY));
            item += 1;
          } else {
            play(el, Math.min(block * BLOCK_STEP, BLOCK_MAX_DELAY));
            block += 1;
          }
        }
      },
      { threshold: 0 },
    );

    const shouldSkip = (el: Element) => {
      if (seen.has(el) || !(el instanceof HTMLElement)) return true;
      if (el.closest(SKIP_SELECTOR)) return true;
      // Đang có animation của trang/khối cha thì không chồng thêm.
      if (el.parentElement?.closest('[data-m]')) return true;
      return false;
    };

    const queue = (el: Element, kind: Kind) => {
      if (shouldSkip(el)) return;
      const html = el as HTMLElement;
      // Bỏ qua phần tử ẩn hoặc đã có animation riêng (vd. trang Khám phá việc làm).
      const style = getComputedStyle(html);
      if (style.display === 'none' || style.position === 'fixed' || style.animationName !== 'none') return;
      seen.add(el);
      kinds.set(el, kind);
      html.dataset.m = 'wait';
      io.observe(el);
    };

    /** Các khối lớn: con trực tiếp của khung trang (bỏ qua một lớp bọc nếu chỉ có một con). */
    const queueBlocksOf = (pageRoot: Element) => {
      let container = pageRoot;
      if (container.children.length === 1 && container.firstElementChild?.children.length) {
        container = container.firstElementChild;
      }
      Array.from(container.children).forEach((child) => queue(child, 'block'));
    };

    const queueItemsIn = (node: Element) => {
      const groups = new Map<Element, Element[]>();
      const candidates: Element[] = node.matches('li, tr, [role="row"], [role="listitem"]')
        ? [node]
        : Array.from(node.querySelectorAll(ITEM_SELECTOR)).slice(0, MAX_ITEMS_PER_BATCH * 2);
      for (const el of candidates) {
        const parent = el.parentElement;
        if (!parent) continue;
        // Chỉ lấy cấp danh sách ngoài cùng trong lô này.
        if (candidates.some((other) => other !== el && other.contains(el))) continue;
        const list = groups.get(parent) ?? [];
        list.push(el);
        groups.set(parent, list);
      }
      let count = 0;
      groups.forEach((items) => {
        if (items.length < 2) return;
        for (const el of items) {
          if (count >= MAX_ITEMS_PER_BATCH) return;
          queue(el, 'item');
          count += 1;
        }
      });
    };

    const isPageRoot = (el: Element) => el.parentElement === main;
    const isBlock = (el: Element) => !!el.parentElement && isPageRoot(el.parentElement);

    // Lần đầu: trang đang có sẵn trong DOM.
    Array.from(main.children).forEach(queueBlocksOf);

    const mo = new MutationObserver((records) => {
      const addedItems = new Map<Element, Element[]>();
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element) || !node.isConnected) return;
          if (isPageRoot(node)) {
            queueBlocksOf(node);
          } else if (isBlock(node)) {
            queue(node, 'block');
          } else if (node.matches('li, tr, [role="row"], [role="listitem"]')) {
            const parent = node.parentElement;
            if (!parent) return;
            const list = addedItems.get(parent) ?? [];
            list.push(node);
            addedItems.set(parent, list);
          } else {
            queueItemsIn(node);
          }
        });
      }
      // Mục danh sách thêm lẻ từng cái (vd. gõ thêm dòng) thì giữ nguyên, chỉ chạy khi thêm cả loạt.
      addedItems.forEach((items) => {
        if (items.length < 2) return;
        items.slice(0, MAX_ITEMS_PER_BATCH).forEach((el) => queue(el, 'item'));
      });
    });
    mo.observe(main, { childList: true, subtree: true });

    return () => {
      mo.disconnect();
      io.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
      main.querySelectorAll<HTMLElement>('[data-m]').forEach(finish);
    };
  }, []);
}
