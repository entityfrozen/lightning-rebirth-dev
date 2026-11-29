
import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeImage,changeGallery,galleryView} from '../privacy-gallery.js';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWZ0AAAAASUVORK5CYII=';
test('gallery selection and deletion survive JSON persistence',()=>{
 const db={users:[],sessions:[]};let result=changeGallery(db,{action:'add',name:'art',data:png});
 const first=result.selected;
 result=changeGallery(db,{action:'add',name:'art2',data:png});
 assert.equal(galleryView(db).images.length,1);
 assert.equal(galleryView(db,true).images.length,2);
 const copy=JSON.parse(JSON.stringify(db));
 changeGallery(copy,{action:'select',id:first});
 assert.equal(galleryView(copy).selected,first);
 changeGallery(copy,{action:'remove',id:first});
 assert.equal(galleryView(copy).selected,null);
 assert.equal(galleryView(copy,true).images.length,1);
});
test('rejects SVG, invalid raster signatures and missing selection',()=>{
 assert.throws(()=>decodeImage('data:image/svg+xml;base64,PHN2Zz4='));
 assert.throws(()=>decodeImage('data:image/png;base64,'+Buffer.from('this is not an image').toString('base64')));
 assert.throws(()=>changeGallery({}, {action:'select',id:'unknown'}));
});
