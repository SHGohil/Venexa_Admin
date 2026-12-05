// gzip-capable static server for the optimised build (SPA fallback), like a production web host
const http=require('http'),fs=require('fs'),path=require('path'),zlib=require('zlib');
const root=process.argv[2], port=+process.argv[3];
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.json':'application/json','.ico':'image/x-icon','.jpg':'image/jpeg'};
http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');
const ext=path.extname(f);const hashed=/-[A-Z0-9]{8}\./.test(f);const h={'Content-Type':types[ext]||'application/octet-stream','Cache-Control':hashed?'public, max-age=31536000, immutable':'no-cache'};
const b=fs.readFileSync(f);if(/gzip/.test(q.headers['accept-encoding']||'')&&/\.(js|css|html|svg|json)$/.test(f)){h['Content-Encoding']='gzip';r.writeHead(200,h);r.end(zlib.gzipSync(b));}else{r.writeHead(200,h);r.end(b);}}).listen(port,()=>console.log('static on',port));
