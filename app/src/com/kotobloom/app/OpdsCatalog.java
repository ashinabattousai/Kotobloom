package com.kotobloom.app;

import android.util.Base64;
import android.util.Xml;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;
import org.xmlpull.v1.XmlPullParser;

final class OpdsCatalog {
    private static final String ATOM="http://www.w3.org/2005/Atom";
    private static final String XML="http://www.w3.org/XML/1998/namespace";
    private static final String ACQUISITION="http://opds-spec.org/acquisition";
    private static final int FEED_LIMIT=2*1024*1024;
    private final LocalBooks books;

    OpdsCatalog(LocalBooks books){this.books=books;}

    JSONObject browse(JSONObject profile,String at) throws Exception{
        URL base=MusicSource.https(profile.getString("url"),true);
        URL address=at.isEmpty()?base:within(base,base,at);
        HttpsURLConnection connection=connect(profile,base,address,false);
        try{
            byte[] bytes=MusicSource.bytes(connection.getInputStream(),FEED_LIMIT);
            return parse(bytes,base,connection.getURL());
        }finally{connection.disconnect();}
    }

    JSONObject download(JSONObject profile,String href,String title) throws Exception{
        URL base=MusicSource.https(profile.getString("url"),true);
        URL address=within(base,base,href);
        String source=profile.getString("url")+'\n'+profile.optString("user")+'\n'+address;
        String bookId="local-"+java.util.UUID.nameUUIDFromBytes(source.getBytes(StandardCharsets.UTF_8));
        HttpsURLConnection connection=connect(profile,base,address,true);
        try(InputStream input=connection.getInputStream()){
            return books.importEpub(input,title.isEmpty()?"OPDS EPUB":title,bookId);
        }finally{connection.disconnect();}
    }

    private static HttpsURLConnection connect(JSONObject profile,URL base,URL requested,boolean book) throws Exception{
        URL url=requested;
        for(int redirects=0;redirects<5;redirects++){
            HttpsURLConnection connection=MusicSource.connect(url);
            boolean keep=false;
            try{
                connection.setRequestProperty("Accept",book?"application/epub+zip, application/octet-stream":"application/atom+xml, application/xml");
                connection.setRequestProperty("Accept-Encoding","identity");
                if(!profile.optString("user").isEmpty()){
                    String credential=profile.getString("user")+":"+profile.optString("password");
                    connection.setRequestProperty("Authorization","Basic "+Base64.encodeToString(credential.getBytes(StandardCharsets.UTF_8),Base64.NO_WRAP));
                }
                int status=connection.getResponseCode();
                if(status>=300&&status<400&&connection.getHeaderField("Location")!=null){
                    url=within(base,url,connection.getHeaderField("Location"));
                    continue;
                }
                if(status==401||status==403)throw new IOException("OPDS 登录失败，请核对账号和密码。");
                if(status!=200)throw new IOException("OPDS 服务器返回 HTTP "+status+"。");
                keep=true;
                return connection;
            }finally{if(!keep)connection.disconnect();}
        }
        throw new IOException("OPDS 重定向次数过多。");
    }

    static JSONObject parse(byte[] xml,URL origin,URL address) throws Exception{
        XmlPullParser parser=Xml.newPullParser();
        parser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES,true);
        if(parser.getFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL))parser.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL,false);
        parser.setInput(new ByteArrayInputStream(xml),null);
        while(parser.getEventType()!=XmlPullParser.START_TAG){
            if(parser.nextToken()==XmlPullParser.DOCDECL)throw new IOException("OPDS 书目不能包含 DTD。");
            if(parser.getEventType()==XmlPullParser.END_DOCUMENT)throw new IOException("OPDS 书目为空。");
        }
        if(!parser.getName().equals("feed")||!ATOM.equals(parser.getNamespace()))
            throw new IOException("此地址未返回 OPDS 1.2 / Atom 书目。");
        URL feedBase=childBase(origin,address,parser);
        int root=parser.getDepth();
        String title="",next="";
        JSONArray rows=new JSONArray();
        for(int event;(event=parser.next())!=XmlPullParser.END_DOCUMENT;){
            if(event==XmlPullParser.END_TAG&&parser.getDepth()==root)break;
            if(event!=XmlPullParser.START_TAG||parser.getDepth()!=root+1||!ATOM.equals(parser.getNamespace()))continue;
            switch(parser.getName()){
                case "entry":
                    JSONObject item=entry(parser,origin,feedBase);
                    if(item!=null&&rows.length()<300)rows.put(item);
                    break;
                case "title":title=label(parser,160);break;
                case "link":
                    if("next".equals(parser.getAttributeValue(null,"rel")))next=href(parser,origin,feedBase);
                    break;
                default:break;
            }
        }
        return new JSONObject().put("title",title).put("next",next).put("items",rows);
    }

    private static JSONObject entry(XmlPullParser parser,URL origin,URL feedBase) throws Exception{
        URL base=childBase(origin,feedBase,parser);
        String title="",folder="",book="",author="";
        int depth=parser.getDepth();
        for(int event;(event=parser.next())!=XmlPullParser.END_DOCUMENT;){
            if(event==XmlPullParser.END_TAG&&parser.getDepth()==depth)break;
            if(event!=XmlPullParser.START_TAG||!ATOM.equals(parser.getNamespace()))continue;
            String name=parser.getName();
            if(parser.getDepth()==depth+2&&name.equals("name")&&author.isEmpty())author=label(parser,120);
            if(parser.getDepth()!=depth+1)continue;
            if(name.equals("title"))title=label(parser,160);
            else if(name.equals("link")){
                String rel=attribute(parser,"rel"),type=attribute(parser,"type").toLowerCase(Locale.ROOT);
                if(book.isEmpty()&&(rel.equals(ACQUISITION)||rel.equals(ACQUISITION+"/open-access"))&&type.startsWith("application/epub+zip"))
                    book=href(parser,origin,base);
                else if(folder.isEmpty()&&type.startsWith("application/atom+xml")&&
                        (rel.isEmpty()||rel.equals("subsection")||rel.equals("alternate")||rel.equals("http://opds-spec.org/sort/new")))
                    folder=href(parser,origin,base);
            }
        }
        if(title.isEmpty()||book.isEmpty()&&folder.isEmpty())return null;
        return new JSONObject().put("title",title).put("author",author).put("href",book.isEmpty()?folder:book)
                .put("kind",book.isEmpty()?"folder":"epub");
    }

    private static String label(XmlPullParser parser,int limit) throws Exception{
        int depth=parser.getDepth();
        StringBuilder text=new StringBuilder();
        for(int event;(event=parser.next())!=XmlPullParser.END_DOCUMENT;){
            if(event==XmlPullParser.END_TAG&&parser.getDepth()==depth)break;
            if(event==XmlPullParser.TEXT&&text.length()<limit){
                String part=parser.getText();
                text.append(part,0,Math.min(part.length(),limit-text.length()));
            }
        }
        return text.toString().trim();
    }

    private static String href(XmlPullParser parser,URL origin,URL base){
        String href=attribute(parser,"href");
        if(href.isEmpty())return "";
        try{return within(origin,childBase(origin,base,parser),href).toString();}
        catch(Exception invalid){return "";}
    }

    private static URL childBase(URL origin,URL base,XmlPullParser parser){
        String href=parser.getAttributeValue(XML,"base");
        if(href==null||href.isEmpty())return base;
        try{return within(origin,base,href);}
        catch(Exception invalid){return base;}
    }

    private static String attribute(XmlPullParser parser,String name){
        String value=parser.getAttributeValue(null,name);
        return value==null?"":value;
    }

    private static URL within(URL origin,URL base,String href) throws IOException{
        if(href.startsWith("?"))href=base.getPath()+href;
        URL url=MusicSource.https(new URL(base,href).toString(),true);
        int port=url.getPort()==-1?443:url.getPort(),originPort=origin.getPort()==-1?443:origin.getPort();
        if(!url.getHost().equalsIgnoreCase(origin.getHost())||port!=originPort)
            throw new IOException("目录链接超出这台 OPDS 服务器。");
        return url;
    }
}
