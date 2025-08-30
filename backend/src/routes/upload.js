import { Router } from 'express'
import multer from 'multer'
import path from 'path'
import fs from 'fs'

const updir = path.resolve('uploads')
if(!fs.existsSync(updir)) fs.mkdirSync(updir, { recursive:true })

const storage = multer.diskStorage({
  destination: (_req, _file, cb)=> cb(null, updir),
  filename: (_req, file, cb)=>{
    const base = Date.now() + '_' + file.originalname.replace(/\s+/g,'_')
    cb(null, base)
  }
})
const upload = multer({ storage })
const r = Router()

r.post('/', upload.single('file'), (req,res)=>{
  const url = '/uploads/' + req.file.filename
  res.json({ url })
})

export default r
