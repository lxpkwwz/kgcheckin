# Incall Android 独立重建与逐目标出包规划

## Context

用户已确认继续由 Trae 实施：在不新增功能的前提下，把现有逆向成果变成可与原包共存的 Android App，先得到可安装、可登录、可查询车辆信息的测试 APK，再逐项恢复原功能。每个目标必须独立验证、提交并推送，避免一次性生成不可验证的大工程。

私有远端 `https://github.com/lxpkwwz/incall` 已核实存在，`main` 当前为 `a87f19b`，包含完整 `artifacts/`、`docs/` 和 `tools/`。当前沙箱没有旧的 `/workspace/incall-rebuild`，也没有原上传 APK，因此先从远端恢复；现有逆向产物足够启动首版开发。当前 `/workspace` 根目录是无关项目，绝不修改。

首个出包目标为 **共存 + 登录 + 车辆只读闭环**。真实控车、PIN 修改、用户授权、维保增删等副作用操作全部后置。

## 固定约束

- 新包名：`incall.car.control.rebuild`；原包 `incall.car.control` 保持不变。
- 不使用 `sharedUserId`，不读取原 App 的 `ccp`，不共享登录态、Provider、Widget 或服务。
- 沿用原启动链 `LauncherActivity → SignInActivity → MainScreenActivity`，不新增业务页面或“对比模式”。
- 不复制原壳、反调试、NativeGate，不绕过服务端校验，不放松 TLS。
- 真实手机号、验证码、密码、Token、车辆 ID、签名私钥、抓包和 APK 不进 Git；日志默认脱敏。
- 文档未证实的字段不臆造；真实响应只提取脱敏结构用于修正 DTO。
- 每个里程碑先 `git status --short`，仅提交相关文件，验收通过后推送；失败则修复，不带着错误进入下一项目标。

## 技术方案

在仓库内新建独立 `android/`，与既有逆向工具隔离：

- Kotlin + XML/ViewBinding + 原生 Activity/ViewModel + Coroutines。
- OkHttp + Kotlin Serialization；以可空 DTO/`JsonObject` 容错解析，未知字段可兼容。
- Android Keystore 保护本应用私有 SharedPreferences 中的会话；不追求读取原 App 加密存储。
- `AppContainer` 手工组装依赖；不引入 Compose、Hilt、Room 等当前非必要框架。
- minSdk 26，compile/target SDK、AGP、Kotlin 和 Gradle wrapper 固定为相互兼容的稳定版本。
- 使用 JDK17 构建；JDK、Android SDK 放在仓库外，`android/local.properties` 不入库。

关键路径：

- `android/settings.gradle.kts`、`android/build.gradle.kts`、`android/gradle.properties`
- `android/app/build.gradle.kts`、`android/app/src/main/AndroidManifest.xml`
- `android/app/src/main/java/incall/car/control/rebuild/AppContainer.kt`
- `ui/launcher/LauncherActivity.kt`、`ui/auth/SignInActivity.kt`、`ui/main/MainScreenActivity.kt`
- `data/api/ChanganApi.kt`、`AuthApi.kt`、`VehicleApi.kt`、`ApiEnvelope.kt`
- `data/auth/TokenCodec.kt`、`PasswordCrypto.kt`、`SessionStore.kt`
- `data/AuthRepository.kt`、`VehicleRepository.kt` 及可空数据模型
- `android/app/src/test/`：请求、解析、加密和状态测试；Keystore 仪器测试放 `androidTest/`

## 逐目标实施

### M0：恢复成果并产出共存壳 APK

1. 将私有仓库恢复到 `/workspace/incall-rebuild`，校验远端提交、文件树和工作区；不触碰 `/workspace` 根项目。
2. 在仓库外准备 JDK17、Android SDK、构建工具和平台；生成 Gradle wrapper。
3. 创建最小 `android/` 工程，配置独立应用名、包名、仅必要权限和调试签名。
4. 更新 `.gitignore`：忽略 `local.properties`、`.gradle/`、`build/`、密钥和本机日志；保留既有 `*.apk` 规则，APK 作为本地交付物而非 Git 大文件。

**验收**：在 `android/` 下通过 `./gradlew testDebugUnitTest lintDebug assembleDebug`；用 `aapt`/`apkanalyzer` 确认 applicationId；检查 Manifest 无原包 Provider/Service/Widget 冲突。

**提交**：仅 Android 骨架、wrapper、`.gitignore` 和 README 构建入口。实际并排安装标记为待真机验证。

### M1：核实协议细节并实现网络底座

1. 精读 `docs/analysis/raw/ilcvblIbs_class.txt`、`Top_class.txt`、`_gwO_http.txt`，先确认：
   - `ka_0vz_f`/`boEpnEuBl` 的 AES 模式、IV、padding、输入输出编码；
   - 密码登录/找回密码的真实表单字段和 RSA 输入编码；
   - 两个车辆列表接口的原始使用场景，不擅自增加主备重试；
   - 各请求是否带 `X-Requested-With`、Cookie 以及 Token 的位置。
2. 实现多 BaseUrl、公共头、按端点请求构造、URL Token 编解码、Cookie 边界、响应信封和 Token 失效识别。
3. 日志只保留请求方法、路径、状态码和脱敏字段结构，不记录 query 中的 Token。
4. `nativeSignRequest` 暂按文档结论不主动注入；只有真实只读请求证明服务端要求时再逆向补齐。

**验收**：JUnit + MockWebServer 覆盖 URL、方法、query、form body、headers、别名、嵌套 `data`、缺字段、错误码和异常响应；AES/RSA 使用由反编译稿得到的已知向量或交叉实现验证。

**提交**：协议核实结论、网络代码和脱敏测试 fixture，不包含真实凭据。

### M2：恢复登录与新 App 独立会话

1. 先实现短信验证码登录：`sendAuthcode → stageOne`，再实现字段已核实的密码登录和找回密码。
2. 恢复 `LauncherActivity → SignInActivity → MainScreenActivity` 路由、输入校验、加载/失败状态和 Token 多别名解析。
3. 用 Keystore + 私有 SharedPreferences 保存 `tk/rtk/cid/ph`；实现登出和进程重启后的会话恢复。
4. 实现原 App 已证实的刷新接口与失效处理，不擅自增加后台自动刷新策略。
5. 免责声明先恢复已确认的原文与 `disclaimer_accepted_v1` 行为；若原文无法从产物取得，不编造法律文本，记录待补项。

**验收**：模拟短信成功/失败、验证码错误、缺 Token、密码加解密、过期、登出和会话恢复；密码登录与验证码登录可分别提交。真实短信、账号和服务端身份校验标记待实测。

### M3：完成车辆只读闭环并交付首个功能 APK

1. 实现用户车辆列表、多车选择、车辆详情和实时车况。
2. 严格按原调用链选择 `/app2/api/user/cars` 或 `/api/cars`；实现 `car/data` 与 `v2/car/detail`。
3. MainScreen 首版只提供查询，不放任何可触发控车的按钮；未知数据展示为 `—`，不根据字段名猜单位或含义。
4. 用脱敏响应结构修正 DTO；如果服务端因客户端身份或签名拒绝，记录真实错误并停止，不尝试绕过。

**验收**：MockWebServer 驱动空列表、多车、字段缺失、接口错误和 Token 失效；重新运行三项构建检查，产出 `android/app/build/outputs/apk/debug/app-debug.apk`。

**提交**：车辆列表、详情、车况可以分目标提交；随后提交阶段测试记录。真机并排安装、登录和真实字段映射必须标为待用户设备验证。

### M4：逐项恢复其余查询功能

按依赖和安全性逐项推进，每项都执行“协议核实 → Mock 测试 → UI → 构建 → 独立提交”：

1. 保养提醒、保养历史。
2. 行程/驾驶行为、数字积分余额。
3. 媒体列表、控车操作历史。
4. 授权用户列表、分享功能查询。
5. 诊断功能：虽然请求是 GET，但 `result-with-insert` 可能写入检测记录，先只做 Mock；真实调用前单独说明副作用并确认。

每项只恢复原菜单和展示，不增加额外分析、推荐或云同步。

### M5：恢复 PIN 与其余写操作

1. 查询/设置/修改/重置 PIN，核实 RSA-OAEP/PKCS1 公钥来源、Cookie、短信码和参数位置。
2. 车辆信息更新、维保新增/删除、授权/移除用户分别实现并独立提交。
3. 所有真实写操作默认只做 Mock 验收；对真实账号执行前逐项取得明确确认。

### M6：恢复控车与远程拍照

1. 完整实现 `ConfirmOverlay`、20 秒节流、联动展开、失败回调和执行历史反馈。
2. App 内 `control/execute` 通道先行，再实现 `photograph` 的 open.iov OAuth + JSON 通道。
3. 实现 PIN 校验和 Token 刷新前置链，保留原二次确认，不增加自动执行或定时控车。
4. 先以 MockWebServer 验证全部请求和状态机；任何真实锁车、解锁、点火、空调、车窗、拍照等指令都必须另行明确确认，绝不批量实测。

### M7：恢复本地油耗、Widget 与后台组件

1. 先核实 `nativeFuel*` 与本地数据结构，再实现 `FuelMainActivity`/`FuelEditActivity`，不假设存储格式。
2. 依次实现 Quick、Status、Full 及 Glass Widget；确保新包名的 Receiver、PendingIntent 和配置页互不冲突。
3. 最后实现 Widget 同步、JobService、Receiver 和原有保活行为；遵循目标 Android 版本的后台/通知限制，不加入额外绕过系统能力。
4. Widget、后台同步、开机恢复和保活必须在真机逐项验证，模拟器或单测通过不能宣称完成。

### M8：原功能对照与最终测试包

1. 建立原功能对照表：33 个组件、39 个端点、页面入口、请求、Mock 验证、真机验证和未解决项。
2. 与原包并排执行相同查询，对比页面结果和请求行为；不修改原包、不读取其私有数据。
3. 清理无用代码和日志，执行完整测试、lint、assembleDebug，交付最终阶段 APK及未验证项清单。
4. 对仍未确认的 Native 签名、字段或资源保持明确标记，不以“看起来可用”替代证据。

## 验证与交付边界

### 无真机/账号时可以完成

- 可复现构建和 APK 包名检查。
- 请求构造、加密向量、容错解析、错误状态、ViewModel/状态机测试。
- 静态检查首版无控车入口，后续写操作有 Mock 覆盖。
- Git 逐目标提交和推送。

### 必须用户环境配合才能宣称通过

- 两 App 同时安装、应用数据互不影响。
- 真实短信/密码登录、Token 刷新、车辆字段映射和服务端客户端身份校验。
- Keystore 进程重启恢复、Widget、后台同步和保活。
- 所有真实写操作及控车；这些逐项确认，不在普通冒烟测试中自动执行。

### 每个目标的固定验收命令

在 `android/` 下执行：

```bash
./gradlew testDebugUnitTest lintDebug assembleDebug
```

随后检查 APK applicationId、Git diff 和提交范围。APK 通过 `computer://` 链接交付；测试日志只记录实际执行结果，未执行的真机项目统一标记“待实测”。
