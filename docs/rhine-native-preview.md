# Kotobloom 的 Rhine Android 预览

「影音」和学习、饮食、游戏使用同一组 Kotobloom 板块标签。唱片室将上游播放器窗口嵌入标签下方，等原生 Qt 画面能读到首帧再显示，并在切去其他板块后保留播放器实例。放映室继续使用已有的影音导航。预览使用独立的包名 `com.kotobloom.app.rhinepreview`，支持 Android 9 及以上 arm64 设备。

影音入口在竖屏呈现 Rhine PC v2.0.0 的全幅归档布局。原生 Qt 绘制立体唱片阵列和详情唱片，Flutter 将 PC 风格的档案信息放在右下方，播放条位于底部。打开歌曲详情会沿用 Qt 的唱片抽取，歌词和控制键仍由原播放器处理。

- Rhine 源码和构建包固定到 `45cd22a14000e791533b07f04ee3ddcf6a9f6ce2`。来源见[源码](https://github.com/Rhine-Music-Database/Rhine-Music-Database-Flutter/tree/45cd22a14000e791533b07f04ee3ddcf6a9f6ce2)和[构建记录](https://github.com/Rhine-Music-Database/Rhine-Music-Database-Flutter/actions/runs/46665100902)。
- 预览的 `RhineActivity` 通过 Android 的嵌入窗口接口复用上游 Activity 及其原生通道。宿主提供当前明暗状态，播放器在进入时读取。Flutter 的页面底色取 Kotobloom 默认明暗背景 `#EAF5F3` 和 `#0F1F1E`。Qt 场景只替换固定构建中的两处背景色字面量。
- 首次构建会在 `app/signing/rhine-preview` 生成本地预览签名。更新预览安装时需要复用最初的签名。上游许可和来源说明位于 `app/licenses/rhine`。
- 竖屏渲染按实际像素分配 Qt 视图尺寸，并为高分辨率屏幕限制 3D 离屏渲染开销。Flutter 的文字层以屏幕分辨率绘制。

构建需要 Flutter 3.47.8、Apktool 3.0.3、Python 3.11+、PowerShell、Node、JDK、Android SDK 36 和 Build Tools 35.0.0。将官方 CI 归档放在 `inputs/rhine-android/rhine-45cd22a-android.zip`，Rhine 源码使用上面固定提交的构建副本。在仓库根目录运行以下命令。

```powershell
./app/build-rhine.ps1 -RhineSource <上游源码副本> -Flutter <flutter.bat> `
  -Artifact ./inputs/rhine-android/rhine-45cd22a-android.zip -Apktool <apktool_3.0.3.jar> `
  -Sdk <Android SDK> -Work <当前会话构建目录>
```

输出为 `outputs/Kotobloom-Rhine-Native-preview.apk`。
