'use strict'

const { readFile } = require('fs/promises')
const path = require('path')
const test = require('ava')
const xmlUrls = require('..')

const { createServer } = require('./helpers')

const opts = { prerender: false }

test.before(async t => {
  t.context.server = await createServer()
})

test.after.always(t => t.context.server.close())

test('Get all URLs from a plain sitemap', async t => {
  const urls = await xmlUrls(`${t.context.server.url}/sitemap.xml`, opts)
  t.snapshot(urls)
})

test('Remove duplicates', async t => {
  const urls = await xmlUrls(`${t.context.server.url}/sitemap_with_duplicates.xml`, opts)
  t.snapshot(urls)
})

test('Get all URLs from more than one sitemap', async t => {
  const sitemapUrl = `${t.context.server.url}/sitemap.xml`
  const urls = await xmlUrls([sitemapUrl, sitemapUrl], opts)
  t.snapshot(urls)
})

test('Get all URLs from a sitemap of sitemaps', async t => {
  const urls = await xmlUrls(`${t.context.server.url}/sitemap_of_sitemaps.xml`, opts)
  t.snapshot(urls)
})

test('markup index still fetches nested sitemaps', async t => {
  const origin = t.context.server.url
  const html = (
    await readFile(path.join(__dirname, 'fixtures/sitemap_of_sitemaps.xml'), 'utf8')
  ).replace(/\{\{origin\}\}/g, origin)
  const urls = await xmlUrls(html, { url: `${origin}/sitemap_of_sitemaps.xml`, ...opts })
  t.true(urls.includes('http://www.sitemappro.com/'))
  t.true(urls.length > 1)
})

test('forwards got 16 gotOpts to html-get', async t => {
  const server = await createServer()
  t.teardown(() => server.close())

  const { port } = new URL(server.url)
  const lookedUpHosts = []
  const dnsLookup = (hostname, options, callback) => {
    lookedUpHosts.push(hostname)
    if (options && options.all) {
      return callback(null, [{ address: '127.0.0.1', family: 4 }])
    }
    callback(null, '127.0.0.1', 4)
  }

  const urls = await xmlUrls(`http://sitemap.test:${port}/sitemap_of_sitemaps.xml`, {
    ...opts,
    gotOpts: {
      dnsLookup,
      headers: { 'x-xml-urls-test': 'got-16' }
    }
  })

  t.true(lookedUpHosts.length >= 1)
  t.true(lookedUpHosts.every(host => host === 'sitemap.test'))
  t.deepEqual(
    server.requests.map(req => req.url),
    ['/sitemap_of_sitemaps.xml', '/sitemap.xml', '/kikobeats_sitemap.xml']
  )
  t.true(server.requests.every(req => req.headers['x-xml-urls-test'] === 'got-16'))
  t.true(urls.includes('http://www.sitemappro.com/'))
  t.true(urls.includes('https://kikobeats.com/'))
})
