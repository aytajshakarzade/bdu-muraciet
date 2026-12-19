import {pipeline,env} from '/vendor/vision/transformers.min.js'
env.allowLocalModels=false
env.backends.onnx.wasm.wasmPaths=location.origin+'/vendor/vision/'
env.backends.onnx.wasm.numThreads=1
const labels={
  'a broken chair or damaged classroom furniture':'Auditoriyada mebelin zədələnməsi',
  'a water leak or flooding on a floor':'Su sızması və ya döşəmədə su',
  'a shattered window or broken glass':'Sınmış şüşə və ya pəncərə',
  'a screenshot of an error message on a computer':'Kompüterdə xəta mesajı',
  'a wireless network router with cables':'Wi-Fi avadanlığı ilə bağlı problem',
  'garbage and litter scattered on the ground':'Ərazidə təmizlik problemi',
  'fire flames and heavy smoke in a building':'Yanğın və ya tüstü təhlükəsi',
  'a normal scene without visible damage':'',
  'a drawing, cartoon or logo':'',
  'a page of text or a document':''
}
let model
export async function identify(file,progress){
  try{
    model??=pipeline('zero-shot-image-classification','Xenova/clip-vit-base-patch32',{device:'wasm',dtype:'q8',progress_callback:progress})
    const run=await model
    const url=URL.createObjectURL(file)
    try{
      const [first,second]=await run(url,Object.keys(labels))
      return first.score>.38 && first.score-second.score>.12?labels[first.label]:''
    }finally{URL.revokeObjectURL(url)}
  }catch(e){model=null;throw e}
}
