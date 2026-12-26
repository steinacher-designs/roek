import { json, serve, user } from '../_shared/util.ts'
import { drain, keys } from '../_shared/pushes.ts'
serve(async req => { await user(req); const b = await req.json(); return json(b.action === 'key' ? { key: (await keys()).pub } : { sent: await drain() }) })
