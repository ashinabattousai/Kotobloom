package com.kotobloom.app;

import android.net.Uri;
import android.util.Base64;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

final class CloudSync {
    interface Vault {
        String read() throws Exception;
        void write(String value) throws Exception;
    }

    private static final int STATE_LIMIT=3*1024*1024;
    private static final String STATE_NAME="kotobloom-state.json.gz";
    private static final String GITHUB="https://api.github.com";
    private final Vault vault;
    private final CardMediaStore media;

    CloudSync(Vault vault,CardMediaStore media){this.vault=vault;this.media=media;}

    JSONObject execute(String action,JSONObject data) throws Exception{
        switch(action){
            case "profile":return describe(profile());
            case "setup":return setup(data,false);
            case "createRepo":return setup(data,true);
            case "forget":vault.write("{}");return new JSONObject();
            case "read":return read(profileRequired());
            case "write":return publish(profileRequired(),data.optString("revision"),data.getJSONObject("manifest"));
            case "media":return transfer(profileRequired(),data.getJSONArray("names"));
            default:throw new IOException("多端同步操作无效。");
        }
    }

    private JSONObject setup(JSONObject input,boolean create) throws Exception{
        String type=input.getString("type");
        JSONObject next=new JSONObject().put("type",type);
        if(type.equals("webdav")){
            if(create)throw new IOException("仅支持新建 GitHub 私有库。");
            String endpoint=MusicSource.https(input.getString("url").trim().replaceFirst("/+$",""),false).toString();
            String user=input.optString("user"),password=input.optString("secret");
            if(user.length()>120||password.length()>512||user.indexOf(':')>=0)throw new IOException("WebDAV 账户格式无效。");
            next.put("url",endpoint).put("user",user).put("secret",password);
            read(next);
        }else if(type.equals("github")){
            String token=input.optString("secret");
            if(!token.matches("[A-Za-z0-9_]{20,300}"))throw new IOException("请输入有效的 GitHub 令牌。");
            next.put("secret",token);
            String owner=input.optString("owner").trim(),repo=input.optString("repo").trim();
            if(create){
                if(!repo.isEmpty()&&!repo.matches("[A-Za-z0-9_.-]{1,100}"))throw new IOException("仓库名称无效。");
                if(repo.isEmpty())repo="kotobloom-sync";
                Response result=github(next,"POST","/user/repos",new JSONObject().put("name",repo).put("private",true)
                        .put("auto_init",true).put("description","Kotobloom personal learning sync"),256*1024);
                result.require(201,"无法创建 GitHub 私有仓库");
                JSONObject created=result.json();
                owner=created.getJSONObject("owner").getString("login");
                repo=created.getString("name");
            }
            if(!owner.matches("[A-Za-z0-9-]{1,40}")||!repo.matches("[A-Za-z0-9_.-]{1,100}")||repo.equals(".")||repo.equals(".."))
                throw new IOException("GitHub 仓库地址无效。");
            next.put("owner",owner).put("repo",repo);
            JSONObject details=verifyPrivate(next);
            next.put("branch",details.getString("default_branch"));
        }else throw new IOException("请选择 WebDAV 或 GitHub。");
        vault.write(next.toString());
        return describe(next);
    }

    private JSONObject read(JSONObject profile) throws Exception{
        boolean github=profile.optString("type").equals("github");
        byte[] content;
        String revision;
        if(github){
            verifyPrivate(profile);
            GitFile file=gitFile(profile,STATE_NAME);
            if(file==null)return empty();
            revision=file.sha;
            content=gitBytes(profile,file,STATE_LIMIT);
        }else{
            Response result=dav(profile,"GET",STATE_NAME,null,null,STATE_LIMIT);
            if(result.status==404)return empty();
            result.require(200,"无法读取 WebDAV 学习清单");
            revision=strongTag(result.etag);
            content=result.body;
        }
        JSONObject state;
        try(GZIPInputStream gzip=new GZIPInputStream(new ByteArrayInputStream(content))){
            state=new JSONObject(new String(MusicSource.bytes(gzip,STATE_LIMIT),StandardCharsets.UTF_8));
        }
        if(state.optInt("version")!=1||state.optJSONObject("data")==null)throw new IOException("远端学习清单格式不兼容。");
        return new JSONObject().put("revision",revision).put("manifest",state);
    }

    private static JSONObject empty() throws Exception{
        return new JSONObject().put("revision","").put("manifest",JSONObject.NULL);
    }

    private JSONObject publish(JSONObject profile,String revision,JSONObject manifest) throws Exception{
        if(manifest.optInt("version")!=1||manifest.optJSONObject("data")==null)throw new IOException("学习清单格式无效。");
        byte[] plain=manifest.toString().getBytes(StandardCharsets.UTF_8);
        if(plain.length>STATE_LIMIT-2048)throw new IOException("同步清单超过 3 MB。");
        byte[] packed;
        try(ByteArrayOutputStream bytes=new ByteArrayOutputStream()){
            try(GZIPOutputStream gzip=new GZIPOutputStream(bytes)){gzip.write(plain);}
            packed=bytes.toByteArray();
        }
        if(profile.getString("type").equals("github")){
            verifyPrivate(profile);
            if(!revision.isEmpty()&&!validSha(revision))throw new IOException("GitHub 清单版本无效。");
            Response result=gitPut(profile,STATE_NAME,packed,revision);
            if(result.status==409)return conflict();
            if(result.status==422){
                GitFile other=gitFile(profile,STATE_NAME);
                String current=other==null?"":other.sha;
                if(!current.equals(revision))return conflict();
            }
            if(result.status!=200&&result.status!=201)result.require(200,"GitHub 学习清单写入失败");
        }else{
            Map<String,String> condition=revision.isEmpty()?Collections.singletonMap("If-None-Match","*"):
                    Collections.singletonMap("If-Match",strongTag(revision));
            Response result=dav(profile,"PUT",STATE_NAME,packed,condition,256*1024);
            if(result.status==412)return conflict();
            if(result.status!=200&&result.status!=201&&result.status!=204)result.require(204,"WebDAV 学习清单写入失败");
        }
        return new JSONObject().put("conflict",false);
    }

    private static JSONObject conflict() throws Exception{return new JSONObject().put("conflict",true);}

    private JSONObject transfer(JSONObject profile,JSONArray names) throws Exception{
        if(names.length()>20)throw new IOException("一批最多同步 20 个媒体文件。");
        boolean github=profile.getString("type").equals("github");
        if(github)verifyPrivate(profile);
        int uploaded=0,downloaded=0;
        Map<String,Map<String,GitFile>> directories=new HashMap<>();
        for(int i=0;i<names.length();i++){
            String name=names.getString(i);
            if(!CardMediaStore.valid(name))throw new IOException("词卡媒体名称无效。");
            boolean local=media.available(new JSONArray().put(name)).length()!=0;
            String prefix=github?"card-media/"+name.substring(name.indexOf('-')+1,name.indexOf('-')+3):"";
            String path=github?prefix+"/"+name:"kotobloom-"+name;
            if(github&&!directories.containsKey(prefix))directories.put(prefix,gitDirectory(profile,prefix));
            GitFile git=github?directories.get(prefix).get(name):null;
            boolean remote=github?git!=null:davExists(profile,path);
            if(local&&remote)continue;
            if(!local&&!remote)throw new IOException("缺少学习清单引用的词卡媒体，请先从保存原件的设备同步。");
            if(local){
                byte[] bytes=MusicSource.bytes(media.open(name),CardMediaStore.CLIP_LIMIT);
                if(github){
                    putGitMedia(profile,prefix,name,bytes);
                }else{
                    Response answer=dav(profile,"PUT",path,bytes,Collections.singletonMap("If-None-Match","*"),128*1024);
                    if(answer.status!=200&&answer.status!=201&&answer.status!=204&&answer.status!=412)
                        answer.require(201,"WebDAV 词卡媒体上传失败");
                }
                uploaded++;
            }else{
                byte[] bytes;
                if(github)bytes=gitBytes(profile,git,CardMediaStore.CLIP_LIMIT);
                else{
                    Response result=dav(profile,"GET",path,null,null,CardMediaStore.CLIP_LIMIT);
                    result.require(200,"WebDAV 词卡媒体下载失败");
                    bytes=result.body;
                }
                media.putVerified(name,bytes);
                downloaded++;
            }
        }
        return new JSONObject().put("uploaded",uploaded).put("downloaded",downloaded);
    }

    private boolean davExists(JSONObject profile,String path) throws Exception{
        Response response=dav(profile,"HEAD",path,null,null,0);
        if(response.status==405||response.status==501){
            response=dav(profile,"GET",path,null,Collections.singletonMap("Range","bytes=0-0"),0);
        }
        if(response.status==404)return false;
        if(response.status!=206)response.require(200,"无法检查 WebDAV 词卡媒体");
        return true;
    }

    private static String strongTag(String value) throws IOException{
        if(value==null||value.isEmpty()||value.length()>256||value.regionMatches(true,0,"W/",0,2)
                ||!value.matches("[\\x21-\\x7e]+")||value.equals("*")||value.contains(","))
            throw new IOException("WebDAV 未提供可用于条件更新的强 ETag。");
        return value;
    }

    private static Response dav(JSONObject profile,String method,String path,byte[] data,Map<String,String> extra,int limit) throws Exception{
        URL url=MusicSource.https(profile.getString("url")+"/"+Uri.encode(path),false);
        String user=profile.optString("user"),pass=profile.optString("secret");
        Map<String,String> headers=new HashMap<>();
        if(!user.isEmpty()||!pass.isEmpty())headers.put("Authorization","Basic "+base64((user+":"+pass).getBytes(StandardCharsets.UTF_8)));
        if(data!=null)headers.put("Content-Type","application/octet-stream");
        if(extra!=null)headers.putAll(extra);
        return request(url,method,headers,data,limit);
    }

    private static String repoPath(JSONObject profile) throws JSONException{
        return "/repos/"+Uri.encode(profile.getString("owner"))+"/"+Uri.encode(profile.getString("repo"));
    }

    private static JSONObject verifyPrivate(JSONObject profile) throws Exception{
        Response result=github(profile,"GET",repoPath(profile),null,512*1024);
        result.require(200,"无法读取 GitHub 仓库");
        JSONObject repo=result.json();
        if(!repo.optBoolean("private"))throw new IOException("学习同步仅支持 GitHub 私有仓库。");
        return repo;
    }

    private static final class GitFile{
        final String sha;
        final int length;
        GitFile(JSONObject value) throws Exception{
            sha=value.getString("sha");length=value.getInt("size");
            if(!validSha(sha)||length<0||!value.getString("type").equals("file"))throw new IOException("GitHub 文件信息无效。");
        }
    }

    private static GitFile gitFile(JSONObject profile,String name) throws Exception{
        String branch=profile.getString("branch");
        Response response=github(profile,"GET",repoPath(profile)+"/contents/"+name+"?ref="+Uri.encode(branch),null,2*1024*1024);
        if(response.status==404)return null;
        response.require(200,"无法读取 GitHub 文件");
        return new GitFile(response.json());
    }

    private static void putGitMedia(JSONObject profile,String directory,String name,byte[] bytes) throws Exception{
        for(int attempt=0;attempt<3;attempt++){
            Response response=gitPut(profile,directory+"/"+name,bytes,"");
            if(response.status==201)return;
            if((response.status==409||response.status==422)&&gitDirectory(profile,directory).containsKey(name))return;
            if(response.status!=409)response.require(201,"GitHub 词卡媒体上传失败");
        }
        throw new IOException("GitHub 词卡媒体发生并发更新，请重试同步。");
    }

    private static Map<String,GitFile> gitDirectory(JSONObject profile,String directory) throws Exception{
        Response response=github(profile,"GET",repoPath(profile)+"/contents/"+directory+"?ref="+Uri.encode(profile.getString("branch")),null,2*1024*1024);
        Map<String,GitFile> files=new HashMap<>();
        if(response.status==404)return files;
        response.require(200,"无法读取 GitHub 词卡媒体清单");
        JSONArray entries=response.json().getJSONArray("entries");
        for(int i=0;i<entries.length();i++){
            JSONObject entry=entries.getJSONObject(i);
            String name=entry.optString("name");
            if(CardMediaStore.valid(name)&&entry.optString("type").equals("file"))files.put(name,new GitFile(entry));
        }
        return files;
    }

    private static byte[] gitBytes(JSONObject profile,GitFile file,int limit) throws Exception{
        if(file.length>limit)throw new IOException("GitHub 文件超过大小限制。");
        Response response=github(profile,"GET",repoPath(profile)+"/git/blobs/"+file.sha,null,limit*2+4096);
        response.require(200,"无法下载 GitHub 文件");
        JSONObject result=response.json();
        if(!result.optString("encoding").equals("base64"))throw new IOException("GitHub 文件编码无效。");
        byte[] bytes=Base64.decode(result.getString("content"),Base64.DEFAULT);
        if(bytes.length!=file.length)throw new IOException("GitHub 文件长度不一致。");
        return bytes;
    }

    private static Response gitPut(JSONObject profile,String name,byte[] bytes,String revision) throws Exception{
        JSONObject body=new JSONObject().put("message","Update Kotobloom learning sync").put("content",base64(bytes))
                .put("branch",profile.getString("branch"));
        if(!revision.isEmpty())body.put("sha",revision);
        return github(profile,"PUT",repoPath(profile)+"/contents/"+name,body,256*1024);
    }

    private static boolean validSha(String sha){return sha.matches("[a-f0-9]{40}");}
    private static String base64(byte[] bytes){return Base64.encodeToString(bytes,Base64.NO_WRAP);}

    private static Response github(JSONObject profile,String method,String path,JSONObject body,int limit) throws Exception{
        Map<String,String> headers=new HashMap<>();
        headers.put("Authorization","Bearer "+profile.getString("secret"));
        headers.put("Accept",method.equals("GET")&&path.contains("/contents/")?"application/vnd.github.object+json":"application/vnd.github+json");
        headers.put("User-Agent","Kotobloom-Android");
        headers.put("X-GitHub-Api-Version","2022-11-28");
        if(body!=null)headers.put("Content-Type","application/json");
        return request(MusicSource.https(GITHUB+path,true),method,headers,
                body==null?null:body.toString().getBytes(StandardCharsets.UTF_8),limit);
    }

    private static final class Response {
        final int status;
        final String etag;
        final byte[] body;
        Response(int status,String etag,byte[] body){this.status=status;this.etag=etag;this.body=body;}
        JSONObject json() throws JSONException{return new JSONObject(new String(body,StandardCharsets.UTF_8));}
        void require(int expected,String message) throws IOException{
            if(status!=expected)throw new IOException(message+"（HTTP "+status+"）。");
        }
    }

    private static Response request(URL url,String method,Map<String,String> headers,byte[] body,int limit) throws Exception{
        HttpsURLConnection link=MusicSource.connect(url);
        try{
            link.setUseCaches(false);link.setRequestMethod(method);link.setReadTimeout(20000);
            link.setRequestProperty("Accept-Encoding","identity");
            for(Map.Entry<String,String> pair:headers.entrySet())link.setRequestProperty(pair.getKey(),pair.getValue());
            if(body!=null){
                link.setDoOutput(true);link.setFixedLengthStreamingMode(body.length);
                try(OutputStream output=link.getOutputStream()){output.write(body);}
            }
            int status=link.getResponseCode();
            byte[] bytes=new byte[0];
            if(limit>0&&status>=200&&status<300&&status!=204){
                try(InputStream input=link.getInputStream()){bytes=MusicSource.bytes(input,limit);}
            }
            return new Response(status,link.getHeaderField("ETag"),bytes);
        }finally{link.disconnect();}
    }

    private JSONObject profile() throws Exception{return new JSONObject(vault.read());}
    private JSONObject profileRequired() throws Exception{
        JSONObject profile=profile();
        if(!profile.has("type"))throw new IOException("请先配置同步位置。");
        return profile;
    }
    private static JSONObject describe(JSONObject profile) throws Exception{
        JSONObject result=new JSONObject();
        for(String key:Arrays.asList("type","url","user","owner","repo","branch"))if(profile.has(key))result.put(key,profile.get(key));
        return result;
    }
}
