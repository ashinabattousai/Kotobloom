package com.kotobloom.app;

import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

public final class NovelSourcesSmoke {
    public static void main(String[] args) throws Exception{
        cookies();
        catalogs();
        System.out.println("PASS: per-plugin cookie persistence, expiry and scope; OPDS directories, same-origin EPUB, pagination and DTD rejection.");
    }

    private static void cookies() throws Exception{
        Set<String> hosts=new LinkedHashSet<>(Arrays.asList("novels.example.com","api.novels.example.com"));
        JSONArray[] disk={null};
        LnReaderCookieJar jar=new LnReaderCookieJar(hosts,null,rows->disk[0]=rows);
        URL directory=new URL("https://novels.example.com/catalog/read");
        jar.accept(directory,Arrays.asList("access=one; Path=/catalog; Secure; HttpOnly",
                "shared=two; Domain=novels.example.com; Path=/; Max-Age=600", "blocked=no; Domain=example.com; Path=/"));
        check(disk[0].length()==2,"cookie host restriction");
        LnReaderCookieJar restored=new LnReaderCookieJar(hosts,disk[0],rows->disk[0]=rows);
        check(restored.header(directory).equals("access=one; shared=two"),"saved cookie restart");
        check(restored.header(new URL("https://novels.example.com/catalogue")).equals("shared=two"),"path boundary");
        check(restored.header(new URL("https://api.novels.example.com/")).equals("shared=two"),"approved domain cookie");
        check(restored.header(new URL("https://other.example.com/")).isEmpty(),"outside plugin domains");
        restored.accept(directory,Collections.singletonList("access=; Path=/catalog; Max-Age=0"));
        check(restored.header(directory).equals("shared=two"),"expired cookie removed");
        restored.importBrowser(new JSONObject().put("novels.example.com","login=browser-session"));
        check(restored.header(directory).contains("login=browser-session"),"web login session import");
        check(!restored.header(new URL("https://api.novels.example.com/")).contains("login="),"browser session stays host-only");
    }

    private static void catalogs() throws Exception{
        URL at=new URL("https://library.example.com/opds/books");
        String feed="<feed xmlns='http://www.w3.org/2005/Atom'><title>Public library</title>"
                +"<link rel='next' href='?page=2'/>"
                +"<entry><title>Series</title><link rel='subsection' type='application/atom+xml;profile=opds-catalog' href='series'/></entry>"
                +"<entry xml:base='/files/'><title>Book</title><author><name>Author</name></author>"
                +"<link rel='http://opds-spec.org/acquisition' type='application/epub+zip' href='study.epub'/></entry>"
                +"<entry><title>Elsewhere</title><link rel='http://opds-spec.org/acquisition' type='application/epub+zip' href='https://else.example.com/a.epub'/></entry>"
                +"</feed>";
        JSONObject parsed=OpdsCatalog.parse(feed.getBytes(StandardCharsets.UTF_8),at,at);
        check(parsed.getString("next").equals(at+"?page=2"),"query-only pagination stays on feed path");
        JSONArray entries=parsed.getJSONArray("items");
        check(entries.length()==2,"reject external acquisition links");
        check(entries.getJSONObject(0).getString("href").endsWith("/opds/series"),"relative navigation");
        JSONObject book=entries.getJSONObject(1);
        check(book.getString("href").endsWith("/files/study.epub")&&book.getString("author").equals("Author"),"xml:base acquisition");
        String poison="<!DOCTYPE feed [<!ENTITY canary SYSTEM 'file:///irrelevant'>]>"+feed;
        boolean rejected=false;
        try{OpdsCatalog.parse(poison.getBytes(StandardCharsets.UTF_8),at,at);}
        catch(Exception expected){rejected=true;}
        check(rejected,"reject DTD");
    }

    private static void check(boolean result,String description){
        if(!result)throw new AssertionError(description);
    }
}
