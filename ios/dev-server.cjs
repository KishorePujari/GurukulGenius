// Loopback only: keep WebKit and the native uploader on the same origin.
const express = require(require.resolve('express', {paths:[__dirname + '/../api']}));
const http = require('node:http');
const app = express();
app.use((req,res,next)=>{
  if (!['localhost:8080','127.0.0.1:8080'].includes(req.headers.host)) return res.sendStatus(403);
  if (!/^\/(v1|uploads)\//.test(req.url)) return next();
  const upstream=http.request({hostname:'127.0.0.1',port:3000,path:req.url,method:req.method,
    headers:{...req.headers,host:'localhost:3000'}},response=>{
    res.writeHead(response.statusCode,response.headers);
    response.pipe(res);
  });
  upstream.on('error',()=>{
    if (!res.headersSent) res.status(502).json({ok:false,error:'Start the local API on port 3000.'});
    else res.destroy();
  });
  res.on('close',()=>upstream.destroy());
  req.pipe(upstream);
});
app.use(express.static(__dirname+'/../web'));
app.listen(8080,'127.0.0.1',()=>console.log('iOS simulator gateway: http://localhost:8080'));
