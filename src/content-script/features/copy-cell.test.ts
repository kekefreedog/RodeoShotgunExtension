import { $, browser, expect } from '@wdio/globals'
import { disable, enable } from './copy-cell.js'
import '../index.scss'

describe('Copy cell text', () => {
  const value = 'Concept art for the station entrance'
  let grid: HTMLElement
  let copied: string

  beforeEach(() => {
    copied = ''
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => { copied = text } }
    })
    grid = document.createElement('div')
    grid.style.cssText = 'position:fixed;top:100px;left:40px;width:90px;overflow:hidden;transform:translateZ(0)'
    grid.innerHTML = `
      <style>
        table { width:100%; table-layout:fixed; border-spacing:0; }
        td { height:24px; padding:0; overflow:hidden; }
        .sg_cell_content, a { display:block; white-space:nowrap; text-overflow:ellipsis; overflow:hidden; }
      </style>
      <table>
        <tr><td class="sg_cell" id="long"><div class="sg_cell_content"><a>${value}</a></div></td></tr>
        <tr><td class="sg_cell" id="short" data_type="number"><div class="sg_cell_content">1,200</div></td></tr>
        <tr><td class="sg_cell" id="check" data_type="checkbox" sg_tip="true"></td></tr>
      </table>`
    document.body.append(grid)
    enable()
  })

  afterEach(() => {
    disable()
    grid.remove()
    Reflect.deleteProperty(navigator, 'clipboard')
    document.querySelectorAll('.toastify').forEach(el => el.remove())
  })

  it('keeps the button reachable outside a clipped grid and copies the full link', async () => {
    await $('#long').moveTo()
    const cell = grid.querySelector('#long')!.getBoundingClientRect()
    const button = document.querySelector('.rdo-copy-icon')!.getBoundingClientRect()
    expect(button.left).toBe(cell.right)
    // Keep both moves in one pointer action so Firefox starts the second
    // move inside the cell instead of at the viewport origin.
    const y = button.top + button.height / 2
    await browser.action('pointer')
      .move({ x: cell.left + cell.width / 2, y, duration: 0 })
      .move({ x: button.left + button.width / 2, y, duration: 200 })
      .down().up().perform()
    expect(copied).toBe(value)
    await $('#check').moveTo()
    await expect($('.rdo-copy-icon')).not.toExist()
  })

  it('flips at the right edge, moves inside after a resize and cleans up on disable', async () => {
    grid.style.left = 'auto'
    grid.style.right = '0'
    await $('#long').moveTo()
    const cell = grid.querySelector('#long')!.getBoundingClientRect()
    const button = document.querySelector('.rdo-copy-icon')!.getBoundingClientRect()
    expect(button.right).toBe(cell.left)
    grid.style.width = '500px'
    await browser.waitUntil(() => !!grid.querySelector('#long .rdo-copy-icon'))
    disable()
    await expect($('.rdo-copy-icon')).not.toExist()
  })

  it('keeps fitting values inline and preserves number formatting for the clipboard', async () => {
    await $('#short').moveTo()
    await $('#short .rdo-copy-icon').click()
    expect(copied).toBe('1200')
  })
})
