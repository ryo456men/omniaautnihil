import {initPage,supabase,setStatus} from "./page-common.js";
const $=id=>document.getElementById(id),BUCKET="ourspace-avatars",MAX_SIZE=3*1024*1024;
let ctx=null,selectedAvatar=null,previewUrl=null;
const avatarTypes={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
function showAvatar(url,name){
 const image=$("profile-avatar-image"),fallback=$("profile-avatar");
 if(url){image.src=url;image.hidden=false;fallback.hidden=true;}
 else{image.removeAttribute("src");image.hidden=true;fallback.hidden=false;fallback.textContent=(name||"Y").trim().charAt(0).toUpperCase();}
}
function clearAvatarSelection(){
 if(previewUrl)URL.revokeObjectURL(previewUrl);
 previewUrl=null;selectedAvatar=null;$("avatar-file").value="";$("avatar-upload").disabled=true;
 const current=ctx?.own?.avatar_path;
 $("avatar-remove").hidden=!current;
 showCurrentAvatar();
}
async function showCurrentAvatar(){
 if(!ctx)return;
 const path=ctx.own?.avatar_path;
 if(!path){showAvatar(null,$("display-name").value);return;}
 const {data,error}=await supabase.storage.from(BUCKET).createSignedUrl(path,3600);
 if(error){setStatus("avatar-status","Your photo is saved, but couldn't be displayed. Refresh to try again.",true);return;}
 showAvatar(data.signedUrl,$("display-name").value);
}
$("avatar-file").addEventListener("change",event=>{
 const file=event.target.files?.[0];if(!file)return;
 if(!avatarTypes[file.type]){clearAvatarSelection();return setStatus("avatar-status","Choose a JPEG, PNG or WebP image.",true);}
 if(file.size<=0||file.size>MAX_SIZE){clearAvatarSelection();return setStatus("avatar-status","Choose an image larger than 0 bytes and no bigger than 3 MB.",true);}
 if(previewUrl)URL.revokeObjectURL(previewUrl);
 selectedAvatar=file;previewUrl=URL.createObjectURL(file);showAvatar(previewUrl,$("display-name").value);
 $("avatar-upload").disabled=false;$("avatar-remove").hidden=true;
 setStatus("avatar-status","Photo selected. Upload it to update your profile.");
});
$("display-name").addEventListener("input",()=>{if(!selectedAvatar&&!ctx?.own?.avatar_path)showAvatar(null,$("display-name").value);});
$("avatar-upload").addEventListener("click",async()=>{
 if(!selectedAvatar)return;
 const file=selectedAvatar,ext=avatarTypes[file.type],button=$("avatar-upload"),oldPath=ctx.own?.avatar_path;
 button.disabled=true;button.textContent="Uploading...";
 let newPath=null;
 try{
  newPath=ctx.user.id+"/"+crypto.randomUUID()+"."+ext;
  const upload=await supabase.storage.from(BUCKET).upload(newPath,file,{contentType:file.type,upsert:false,cacheControl:"3600"});
  if(upload.error)throw upload.error;
  const saved=await supabase.from("profiles").upsert({id:ctx.user.id,display_name:$("display-name").value.trim()||ctx.own?.display_name||"",avatar_path:newPath,updated_at:new Date().toISOString()});
  if(saved.error){await supabase.storage.from(BUCKET).remove([newPath]);throw saved.error;}
  ctx.own={...ctx.own,avatar_path:newPath};
  if(oldPath){const removed=await supabase.storage.from(BUCKET).remove([oldPath]);if(removed.error)console.warn("Old profile photo cleanup failed:",removed.error);}
  clearAvatarSelection();await showCurrentAvatar();setStatus("avatar-status","Your profile photo has been updated.");
 }catch(error){setStatus("avatar-status",error.message||"Couldn't update your photo.",true);if(newPath&&ctx.own?.avatar_path!==newPath)await supabase.storage.from(BUCKET).remove([newPath]);}
 finally{button.textContent="Upload photo";button.disabled=!selectedAvatar;}
});
$("avatar-remove").addEventListener("click",async()=>{
 const oldPath=ctx.own?.avatar_path;if(!oldPath)return;
 const button=$("avatar-remove");button.disabled=true;
 try{
  const {error}=await supabase.from("profiles").update({avatar_path:null,updated_at:new Date().toISOString()}).eq("id",ctx.user.id);
  if(error)throw error;
  ctx.own={...ctx.own,avatar_path:null};showAvatar(null,$("display-name").value);
  const removed=await supabase.storage.from(BUCKET).remove([oldPath]);
  if(removed.error)console.warn("Profile photo cleanup failed:",removed.error);
  button.hidden=true;setStatus("avatar-status","Profile photo removed.");
 }catch(error){setStatus("avatar-status",error.message||"Couldn't remove your photo.",true);}
 finally{button.disabled=false;}
});
$("profile-form").addEventListener("submit",async ev=>{
 ev.preventDefault();const name=$("display-name").value.trim();
 if(!name||name.length>40)return setStatus("settings-status","Use a name between 1 and 40 characters.",true);
 const button=$("profile-save");button.disabled=true;
 try{
  const {error}=await supabase.from("profiles").upsert({id:ctx.user.id,display_name:name,updated_at:new Date().toISOString()});
  if(error)throw error;
  const meta=await supabase.auth.updateUser({data:{display_name:name}});
  if(meta.error)console.warn("Auth metadata refresh failed:",meta.error.message);
  ctx.own={...ctx.own,display_name:name};$("member-you").textContent=name;
  if(!ctx.own.avatar_path)showAvatar(null,name);
  setStatus("settings-status","Your name has been updated.");
 }catch(error){setStatus("settings-status",error.message||"Couldn't update your profile.",true);}
 finally{button.disabled=false;}
});
$("delete-account").addEventListener("click",async()=>{
 const confirmation=prompt("This permanently deletes your Ourspace account and your own content. Type DELETE to continue.");
 if(confirmation!=="DELETE")return;
 const button=$("delete-account");button.disabled=true;button.textContent="Deleting account...";
 setStatus("delete-account-status","Removing your uploaded photos and account data...");
 try{
  const avatarPath=ctx.own?.avatar_path;
  if(avatarPath){
   const removed=await supabase.storage.from("ourspace-avatars").remove([avatarPath]);
   if(removed.error)throw removed.error;
  }
  const memoryFolder=ctx.coupleId+"/"+ctx.user.id;
  const memoryList=await supabase.storage.from("ourspace-memories").list(memoryFolder,{limit:1000});
  if(memoryList.error)throw memoryList.error;
  const memoryPaths=(memoryList.data||[]).filter(item=>item.name).map(item=>memoryFolder+"/"+item.name);
  if(memoryPaths.length){
   const removed=await supabase.storage.from("ourspace-memories").remove(memoryPaths);
   if(removed.error)throw removed.error;
  }
  const {error}=await supabase.rpc("delete_my_account");
  if(error)throw error;
  await supabase.auth.signOut();
  location.replace("./auth.html");
 }catch(error){
  button.disabled=false;button.textContent="Delete my account";
  setStatus("delete-account-status",error.message||"Account deletion failed. Nothing further was deleted.",true);
 }
});
$("settings-signout").addEventListener("click",async()=>{
 const button=$("settings-signout");button.disabled=true;
 const {error}=await supabase.auth.signOut();
 if(error){button.disabled=false;setStatus("page-global-status",error.message,true);return;}
 location.replace("./auth.html");
});
try{
 ctx=await initPage("settings");
 if(ctx){
  // Populate account and couple details before loading optional avatar metadata.
  const name=ctx.own?.display_name||ctx.user.user_metadata?.display_name||"";
  $("display-name").value=name;
  $("member-you").textContent=name||"You";
  $("member-partner").textContent=ctx.partner?.display_name||"Not joined yet";
  $("account-email").textContent=ctx.user.email||"Unavailable";
  const {data:ownProfile,error:profileError}=await supabase.from("profiles").select("avatar_path").eq("id",ctx.user.id).maybeSingle();
  if(profileError)throw profileError;
  ctx.own={...ctx.own,...ownProfile};
  $("avatar-remove").hidden=!ctx.own?.avatar_path;
  await showCurrentAvatar();
 }
}catch(error){setStatus("page-global-status",error.message||"Couldn't load settings.",true);}
window.addEventListener("beforeunload",()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);});
