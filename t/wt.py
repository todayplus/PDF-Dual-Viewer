import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'] if len(sys.argv)>2 else [])
        pg = await b.new_page()
        pg.on('console', lambda m: print('console:', m.text))
        await pg.goto(sys.argv[1]); await pg.wait_for_timeout(800)
        print(await pg.inner_text('#o'))
        await b.close()
asyncio.run(main())
