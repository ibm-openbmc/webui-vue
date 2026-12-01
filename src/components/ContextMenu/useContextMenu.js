import { onMounted, onBeforeUnmount } from 'vue';
import { registerPageItems } from './contextMenuRegistry';

// Registers page specific context menu items while the calling component is
// mounted. Call it from setup().
//   items    - array, ref or getter returning menu items
//   handlers - object mapping item key -> function
//   hide     - array of common item keys to remove on this page,
//              e.g. hide: ['screenshot']
// A page item with the same key as a common item replaces the common item.
const useContextMenu = ({ items = [], handlers = {}, hide = [] } = {}) => {
  let unregister;
  onMounted(() => {
    unregister = registerPageItems({ items, handlers, hide });
  });
  onBeforeUnmount(() => {
    unregister?.();
  });
};

export default useContextMenu;
