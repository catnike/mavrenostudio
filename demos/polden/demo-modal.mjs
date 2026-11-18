export function createDemoModal(dialog, panel, {onClose = () => {}, fallback, status} = {}) {
 let opener
 let openerAction
 let openerId
 const statusHome = status?.parentElement
 const statusNext = status?.nextSibling
 const controls = () => [...panel.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
  .filter(element => !element.disabled && element.tabIndex >= 0 && element.getClientRects().length)

 function label() {
  const heading = panel.querySelector('h2')
  if (!heading) return
  heading.id = dialog.id + '-title'
  heading.tabIndex = -1
  dialog.setAttribute('aria-labelledby', heading.id)
 }

 function setContent(html, focus = false) {
  panel.innerHTML = html
  label()
  if (focus) panel.querySelector('h2')?.focus({preventScroll:true})
 }

 dialog.addEventListener('keydown', event => {
  if (event.key !== 'Tab') return
  const items = controls()
  const index = items.indexOf(document.activeElement)
  if (index === -1 || (event.shiftKey ? index === 0 : index === items.length - 1)) {
   event.preventDefault()
   const destination = event.shiftKey ? items.at(-1) : items[0]
   ;(destination || panel.querySelector('h2'))?.focus()
  }
 })

 dialog.addEventListener('close', () => {
  if (dialog.open) return
  if (statusHome && status) statusHome.insertBefore(status, statusNext)
  onClose()
  const target = opener?.isConnected ? opener : openerAction && [...document.querySelectorAll('[data-act]')]
   .find(element => element.dataset.act === openerAction && element.dataset.id === openerId && !dialog.contains(element))
  ;(target || fallback?.())?.focus({preventScroll:true})
 })

 return {
  open(html) {
   const fresh = !dialog.open
   if (fresh) {
    opener = document.activeElement
    openerAction = opener?.dataset?.act
    openerId = opener?.dataset?.id
   }
   setContent(html)
   if (fresh) {
    if (status) dialog.append(status)
    dialog.showModal()
   }
   panel.querySelector('h2')?.focus({preventScroll:true})
  },
  replace(html) {
   const active = document.activeElement
   const focus = panel.contains(active)
   const action = active?.dataset?.act
   const id = active?.dataset?.id
   setContent(html)
   if (focus) {
    const matching = action && controls().find(element => element.dataset.act === action && element.dataset.id === id)
    ;(matching || panel.querySelector('h2'))?.focus({preventScroll:true})
   }
  },
  close() {
   if (dialog.open) dialog.close()
  },
 }
}
