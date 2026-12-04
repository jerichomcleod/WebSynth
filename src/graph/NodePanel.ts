import { LiteGraph, type LGraph, type LGraphCanvas } from '@comfyorg/litegraph'

const NODE_TYPE_DATA = 'application/x-websynth-node-type'

/**
 * Left sidebar listing every registered node type by category, as an
 * alternative to the right-click "Add Node" menu. Clicking an entry drops
 * that node at the center of the current viewport; dragging one onto the
 * canvas drops it wherever the cursor is released instead.
 */
export function buildNodePanel(container: HTMLElement, graph: LGraph, canvas: LGraphCanvas): void {
  container.innerHTML = ''
  const categories = LiteGraph.getNodeTypesCategories(graph.filter ?? undefined)
    .filter(Boolean)
    .sort()

  for (const category of categories) {
    const section = document.createElement('div')
    section.className = 'np-category'

    const title = document.createElement('div')
    title.className = 'np-category-title'
    title.textContent = category.replace(/\/$/, '')
    section.append(title)

    const nodeTypes = LiteGraph.getNodeTypesInCategory(category.replace(/\/$/, ''), graph.filter ?? undefined)
    for (const nodeType of nodeTypes) {
      if (nodeType.skip_list) continue
      const type = nodeType.type ?? ''
      const btn = document.createElement('button')
      btn.className = 'np-node-btn'
      btn.textContent = nodeType.title ?? type
      btn.draggable = true
      btn.addEventListener('click', () => {
        addNodeAt(graph, type, viewportCenter(canvas))
      })
      btn.addEventListener('dragstart', e => {
        e.dataTransfer?.setData(NODE_TYPE_DATA, type)
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
      })
      section.append(btn)
    }
    container.append(section)
  }

  const canvasEl = canvas.canvas
  canvasEl.addEventListener('dragover', e => {
    if (!e.dataTransfer?.types.includes(NODE_TYPE_DATA)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  })
  canvasEl.addEventListener('drop', e => {
    const type = e.dataTransfer?.getData(NODE_TYPE_DATA)
    if (!type) return
    e.preventDefault()
    addNodeAt(graph, type, screenToGraph(canvas, e.clientX, e.clientY))
  })
}

function addNodeAt(graph: LGraph, type: string, center: [number, number]): void {
  const node = LiteGraph.createNode(type)
  if (!node) return
  node.pos = [center[0] - (node.size?.[0] ?? 0) / 2, center[1] - (node.size?.[1] ?? 0) / 2]
  graph.add(node)
}

/** The graph-space point currently at the center of the visible canvas. */
function viewportCenter(canvas: LGraphCanvas): [number, number] {
  const { offset, scale } = canvas.ds
  const rect = canvas.canvas.getBoundingClientRect()
  return [
    (rect.width / 2) / scale - offset[0],
    (rect.height / 2) / scale - offset[1],
  ]
}

/** Converts a page-space point (e.g. a drop event's clientX/clientY) to graph space. */
function screenToGraph(canvas: LGraphCanvas, clientX: number, clientY: number): [number, number] {
  const { offset, scale } = canvas.ds
  const rect = canvas.canvas.getBoundingClientRect()
  return [
    (clientX - rect.left) / scale - offset[0],
    (clientY - rect.top) / scale - offset[1],
  ]
}
