import {initPage,supabase,setStatus} from "./page-common.js";
const $=id=>document.getElementById(id),BUCKET="ourspace-memories",MAX_SIZE=5*1024*1024;
let ctx=null,previewUrl=null,selectedFile=null,editingMemory=null;
const todayLocal=()=>{const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,10);};
function extension(file){return({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[file.type]||null;}
function clearSelection(){
 if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;selectedFile=null;$("memory-file").value="";
 $("memory-preview").classList.remove("is-visible");$("memory-dropzone").hidden=false;$("memory-preview-image").removeAttribute("src");
 $("memory-file-name").textContent="";$("memory-file-size").textContent="";$("memory-save").disabled=true;
}
function chooseFile(file){
 if(!file)return;const ext=extension(file);
 if(!ext){clearSelection();setStatus("memory-status","That file type isn't supported. Choose JPEG, PNG, WebP or GIF.",true);return;}
 if(file.size<=0||file.size>MAX_SIZE){clearSelection();setStatus("memory-status","This photo must be larger than 0 bytes and no bigger than 5 MB.",true);return;}
 if(previewUrl)URL.revokeObjectURL(previewUrl);selectedFile=file;previewUrl=URL.createObjectURL(file);
 $("memory-preview-image").src=previewUrl;$("memory-file-name").textContent=file.name;
 $("memory-file-size").textContent=(file.size/1024/1024).toFixed(2)+" MB · ready to save";
 $("memory-preview").classList.add("is-visible");$("memory-dropzone").hidden=true;$("memory-save").disabled=false;
 setStatus("memory-status","Photo ready. Add a caption and save your moment.");
}
async function load(){
 const {data,error}=await supabase.from("memories").select("id,author_id,caption,memory_date,image_path").eq("couple_id",ctx.coupleId).order("memory_date",{ascending:false});
 if(error)throw error;const grid=$("memory-grid");grid.replaceChildren();
 $("memory-count").textContent=(data?.length||0)+" "+((data?.length||0)===1?"moment":"moments");
 if(!data?.length){grid.innerHTML='<div class="page-empty" style="grid-column:1/-1"><span class="symbol">✦</span><h3>Your story starts here.</h3><p>Add the first photograph worth keeping. It will live here for both of you.</p></div>';return;}
 const urls=await Promise.all(data.map(async item=>{const r=await supabase.storage.from(BUCKET).createSignedUrl(item.image_path,3600);return r.error?{item,error:r.error}:{item,url:r.data.signedUrl};}));
 for(const result of urls){
  if(!result.url){const error=document.createElement("div");error.className="memory-error";error.textContent="A photo couldn't be loaded. Refresh the page to try again.";grid.append(error);continue;}
  const card=document.createElement("article");card.className="memory-tile";
  const img=document.createElement("img");img.src=result.url;img.alt=result.item.caption;img.loading="lazy";
  const caption=document.createElement("span");caption.textContent=result.item.caption+" · "+result.item.memory_date;card.append(img,caption);
  if(result.item.author_id===ctx.user.id){
   const actions=document.createElement("div");actions.className="memory-tile-actions";
   const edit=document.createElement("button");edit.type="button";edit.className="memory-edit";edit.textContent="Edit";edit.setAttribute("aria-label","Edit memory: "+result.item.caption);edit.addEventListener("click",()=>openEditor(result.item));
   const del=document.createElement("button");del.type="button";del.className="memory-delete";del.textContent="Delete";del.setAttribute("aria-label","Delete memory: "+result.item.caption);del.addEventListener("click",()=>remove(result.item,del));
   actions.append(edit,del);card.append(actions);
  }
  grid.append(card);
 }
}
function openEditor(item){
 editingMemory=item;$("memory-edit-caption").value=item.caption;$("memory-edit-date").value=item.memory_date;
 $("memory-edit-status").textContent="";$("memory-edit-backdrop").hidden=false;$("memory-edit-caption").focus();
}
function closeEditor(){$("memory-edit-backdrop").hidden=true;editingMemory=null;}
$("memory-edit-cancel").addEventListener("click",closeEditor);
$("memory-edit-backdrop").addEventListener("click",event=>{if(event.target===$("memory-edit-backdrop"))closeEditor();});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!$("memory-edit-backdrop").hidden)closeEditor();});
$("memory-edit-form").addEventListener("submit",async event=>{
 event.preventDefault();if(!editingMemory)return;
 const caption=$("memory-edit-caption").value.trim(),date=$("memory-edit-date").value;
 if(!caption||caption.length>100)return setStatus("memory-edit-status","Caption must be 1 to 100 characters.",true);
 if(!date||date>todayLocal())return setStatus("memory-edit-status","Choose a valid date that isn't in the future.",true);
 const button=$("memory-edit-save");button.disabled=true;
 try{
  const {error}=await supabase.from("memories").update({caption,memory_date:date}).eq("id",editingMemory.id).eq("author_id",ctx.user.id);
  if(error)throw error;closeEditor();setStatus("memory-status","Memory details updated.");await load();
 }catch(error){setStatus("memory-edit-status",error.message||"Couldn't update this memory.",true);}
 finally{button.disabled=false;}
});
async function remove(item,button){
 if(!confirm("Delete this memory? This cannot be undone."))return;button.disabled=true;
 const {error}=await supabase.from("memories").delete().eq("id",item.id).eq("author_id",ctx.user.id);
 if(error){button.disabled=false;setStatus("memory-status",error.message,true);return;}
 const {error:storageError}=await supabase.storage.from(BUCKET).remove([item.image_path]);
 if(storageError){setStatus("memory-status","The memory was removed, but its photo could not be cleaned up from storage. Please contact support.",true);console.error("Memory storage cleanup failed",storageError);}
 else setStatus("memory-status","Memory deleted.");
 await load();
}
$("memory-file").addEventListener("change",event=>chooseFile(event.target.files?.[0]));
$("memory-remove-file").addEventListener("click",clearSelection);
const drop=$("memory-dropzone");
for(const type of ["dragenter","dragover"])drop.addEventListener(type,event=>{event.preventDefault();event.stopPropagation();drop.classList.add("is-dragging");});
for(const type of ["dragleave","drop"])drop.addEventListener(type,event=>{event.preventDefault();event.stopPropagation();drop.classList.remove("is-dragging");});
drop.addEventListener("drop",event=>chooseFile(event.dataTransfer?.files?.[0]));
$("memory-form").addEventListener("submit",async event=>{
 event.preventDefault();const file=selectedFile,caption=$("memory-caption").value.trim(),date=$("memory-date").value,ext=file?extension(file):null;
 if(!file||!ext)return setStatus("memory-status","Choose a photo before saving.",true);
 if(file.size<=0||file.size>MAX_SIZE)return setStatus("memory-status","Photo must be larger than 0 bytes and no bigger than 5 MB.",true);
 if(!caption||caption.length>100)return setStatus("memory-status","Caption must be 1 to 100 characters.",true);
 if(!date||date>todayLocal())return setStatus("memory-status","Choose a valid date that isn't in the future.",true);
 const button=$("memory-save"),progress=$("memory-progress");button.disabled=true;button.textContent="Saving your moment...";progress.classList.add("is-active");
 setStatus("memory-status","Uploading your photo securely. Keep this page open for a moment.");let path=null;
 try{
  path=ctx.coupleId+"/"+ctx.user.id+"/"+crypto.randomUUID()+"."+ext;
  const upload=await supabase.storage.from(BUCKET).upload(path,file,{contentType:file.type,upsert:false,cacheControl:"3600"});
  if(upload.error)throw upload.error;
  const insert=await supabase.from("memories").insert({couple_id:ctx.coupleId,author_id:ctx.user.id,caption,memory_date:date,image_path:path});
  if(insert.error){const cleanup=await supabase.storage.from(BUCKET).remove([path]);if(cleanup.error)console.error("Orphan image cleanup failed",cleanup.error);throw insert.error;}
  clearSelection();$("memory-form").reset();$("memory-date").value=todayLocal();setStatus("memory-status","Saved. Another little piece of your story, kept.");await load();
 }catch(error){setStatus("memory-status",error.message||"Couldn't save this memory.",true);}
 finally{progress.classList.remove("is-active");button.textContent="Save this memory";button.disabled=!selectedFile;}
});
try{ctx=await initPage("memories");if(ctx){$("memory-date").value=todayLocal();await load();}}
catch(error){setStatus("page-global-status",error.message||"Couldn't load the memory vault.",true);}
window.addEventListener("beforeunload",()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);});
