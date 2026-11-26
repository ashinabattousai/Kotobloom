'use strict';

// Follow the visible UI to reveal an action in quick settings or the extra home shelf.
async function clickAction(target) {
  const disclosure = target.locator('xpath=ancestor::details[not(@open)][1]');
  if (await disclosure.count()) await disclosure.locator(':scope > summary').click();
  await target.click();
}
module.exports = {clickAction};
