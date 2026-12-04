import { LGraphCanvas, LiteGraph, ContextMenu } from '@comfyorg/litegraph'
import type { LGraphNode } from '@comfyorg/litegraph'

interface CategoryEntry {
  value: string
  content: string
  has_submenu: boolean
  callback: (value: CategoryEntry, options: unknown, mouseEvent: MouseEvent, contextMenu: ContextMenu<string>) => void
}

/**
 * litegraph's own built-in "Add Node" category-menu builder
 * (LGraphCanvas.onMenuAdd) has a real bug: its recursive inner function
 * closes over the *original* right-click event and never threads the
 * current item's own click event through the recursion, so every nested
 * category submenu is positioned at the first click's location instead of
 * next to whichever item you actually clicked. This replaces it with an
 * otherwise-identical implementation that passes the real per-level event
 * through — not a vendor-file patch, since the deprecated package will
 * never see another release to carry a real fix.
 */
export function fixAddNodeMenu(): void {
  LGraphCanvas.onMenuAdd = function (
    _value: unknown,
    _options: unknown,
    event: MouseEvent,
    prevMenu?: ContextMenu<string>,
    callback?: (node: LGraphNode | null) => void,
  ): boolean | undefined {
    const canvas = LGraphCanvas.active_canvas
    const graph = canvas.graph
    if (!graph) return undefined

    buildLevel('', prevMenu, event)
    return false

    function buildLevel(baseCategory: string, parentMenu: ContextMenu<string> | undefined, menuEvent: MouseEvent): void {
      if (!graph) return
      const categories = LiteGraph.getNodeTypesCategories(canvas.filter ?? graph.filter ?? undefined)
        .filter(category => category.startsWith(baseCategory))
      const entries: CategoryEntry[] = []

      for (const category of categories) {
        if (!category) continue
        const categoryName = category.replace(new RegExp(`^(${baseCategory})`), '').split('/', 1)[0]
        const categoryPath = baseCategory === '' ? `${categoryName}/` : `${baseCategory}${categoryName}/`
        if (entries.some(entry => entry.value === categoryPath)) continue
        entries.push({
          value: categoryPath,
          content: categoryName,
          has_submenu: true,
          callback: (value, _opts, mouseEvent, contextMenu) => {
            buildLevel(value.value, contextMenu, mouseEvent)
          },
        })
      }

      const nodeTypes = LiteGraph.getNodeTypesInCategory(baseCategory.slice(0, -1), canvas.filter ?? graph.filter ?? undefined)
      for (const nodeType of nodeTypes) {
        if (nodeType.skip_list) continue
        entries.push({
          value: nodeType.type ?? '',
          content: nodeType.title ?? nodeType.type ?? '',
          has_submenu: false,
          callback: (value, _opts, _mouseEvent, contextMenu) => {
            if (!canvas.graph) return
            const firstEvent = contextMenu.getFirstEvent()
            canvas.graph.beforeChange()
            const node = LiteGraph.createNode(value.value)
            if (node) {
              if (firstEvent) node.pos = canvas.convertEventToCanvasOffset(firstEvent)
              canvas.graph.add(node)
            } else {
              console.warn('Failed to create node of type:', value.value)
            }
            callback?.(node)
            canvas.graph.afterChange()
          },
        })
      }

      // entries' shape matches litegraph's own dynamic menu-item contract exactly (see addItem's handling of `value.submenu`/`.callback`), not its narrower typed IContextMenuValue.
      new ContextMenu(entries as unknown as never[], { event: menuEvent, parentMenu })
    }
  }
}
