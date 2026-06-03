import { ref } from 'vue'
import { isH5 } from '../constants.js'

const STORAGE_KEY_PATH = 'alarm_audio_path'
const STORAGE_KEY_NAME = 'alarm_audio_name'

export function useAudio(showModal) {
    const audioPath = ref('')
    const audioName = ref('')
    const isPreviewing = ref(false)

    let innerAudio = null
    let globalAudio = null

    // 初始化时从本地存储恢复上次选择的音乐
    function restoreAudioFromStorage() {
        try {
            const savedPath = uni.getStorageSync(STORAGE_KEY_PATH)
            const savedName = uni.getStorageSync(STORAGE_KEY_NAME)
            if (savedPath) {
                audioPath.value = savedPath
                audioName.value = savedName || savedPath.split('/').pop()
                console.log('[存储] 恢复音乐路径', savedPath)
            }
        } catch (e) {
            console.warn('[存储] 恢复失败', e)
        }
    }

    // 保存音乐路径到本地存储
    function saveAudioToStorage(path, name) {
        try {
            uni.setStorageSync(STORAGE_KEY_PATH, path)
            uni.setStorageSync(STORAGE_KEY_NAME, name)
            console.log('[存储] 保存音乐路径成功', path)
        } catch (e) {
            console.warn('[存储] 保存失败', e)
        }
    }

    async function requestStoragePermissions() {
        // #ifdef APP-PLUS-ANDROID
        const systemInfo = uni.getSystemInfoSync()
        const osVersion = parseInt(systemInfo.osVersion)
        let permissions = []
        if (osVersion >= 33) {
            permissions = ['android.permission.READ_MEDIA_AUDIO']
        } else {
            permissions = [
                'android.permission.READ_EXTERNAL_STORAGE',
                'android.permission.WRITE_EXTERNAL_STORAGE'
            ]
        }
        return new Promise((resolve) => {
            plus.android.requestPermissions(
                permissions,
                (res) => {
                    const granted = permissions.every(p => res.granted.includes(p))
                    resolve(granted)
                },
                (err) => {
                    console.error('[权限] 请求失败', err)
                    resolve(false)
                }
            )
        })
        // #endif
        // #ifndef APP-PLUS-ANDROID
        return Promise.resolve(true)
        // #endif
    }

    function stopAudio() {
        if (isH5 && globalAudio) {
            globalAudio.pause()
            globalAudio.currentTime = 0
            globalAudio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='
        } else if (innerAudio) {
            innerAudio.stop()
            innerAudio.destroy()
            innerAudio = null
        }
        isPreviewing.value = false
    }

    function playAudio(loop = false) {
        if (!audioPath.value) return
        stopAudio()

        if (isH5) {
            if (!globalAudio) globalAudio = new Audio()
            globalAudio.src = audioPath.value
            globalAudio.loop = loop
            globalAudio.play()
                .then(() => {
                    console.log(`[音频] H5 播放，loop=${loop}`)
                    if (!loop) isPreviewing.value = true
                })
                .catch(err => {
                    console.error('[音频] H5播放失败', err)
                    showModal('播放失败', '请点击页面激活音频')
                    stopAudio()
                })
        } else {
            innerAudio = uni.createInnerAudioContext()
            innerAudio.src = audioPath.value
            innerAudio.loop = loop
            innerAudio.onPlay(() => {
                console.log(`[音频] App播放，loop=${loop}`)
                if (!loop) isPreviewing.value = true
            })
            innerAudio.onEnded(() => !loop && stopAudio())
            innerAudio.onError(err => {
                console.error('[音频] App播放错误', err)
                showModal('播放失败', `错误码：${err.errCode}`)
                stopAudio()
            })
            innerAudio.play()
        }
    }

    // 将 content:// URI 复制到沙盒，保留原始扩展名（兼容 mp3/flac 等）
    function copyUriToSandbox(uri, originalFileName) {
        return new Promise((resolve) => {
            // #ifdef APP-PLUS
            try {
                const ext = (originalFileName || 'audio').split('.').pop().toLowerCase() || 'mp3'
                const sandboxPath = plus.io.convertLocalFileSystemURL(`_doc/audio_tmp_${Date.now()}.${ext}`)

                const mainActivity = plus.android.runtimeMainActivity()
                const contentResolver = mainActivity.getContentResolver()
                const Uri = plus.android.importClass('android.net.Uri')
                const FileOutputStream = plus.android.importClass('java.io.FileOutputStream')
                const ByteArray = plus.android.importClass('java.lang.reflect.Array')
                const Byte = plus.android.importClass('java.lang.Byte')

                const inputStream = contentResolver.openInputStream(Uri.parse(uri))
                const outputStream = new FileOutputStream(sandboxPath)
                const buffer = ByteArray.newInstance(Byte.TYPE, 8192)

                let len
                while ((len = inputStream.read(buffer)) !== -1) {
                    outputStream.write(buffer, 0, len)
                }
                inputStream.close()
                outputStream.close()

                console.log(`[沙盒复制] 成功: ${sandboxPath}`)
                resolve(sandboxPath)
            } catch (e) {
                console.error('[沙盒复制] 失败，使用原始URI', e)
                resolve(uri)
            }
            // #endif
        })
    }

    function chooseAudioWithIntent(t) {
        // #ifdef APP-PLUS
        try {
            const main = plus.android.runtimeMainActivity()
            const Intent = plus.android.importClass('android.content.Intent')
            const intent = new Intent(Intent.ACTION_GET_CONTENT)
            intent.setType('audio/*')
            intent.addCategory(Intent.CATEGORY_OPENABLE)

            main.onActivityResult = async (requestCode, resultCode, data) => {
                if (requestCode === 1001) {
                    if (resultCode === -1 && data) {
                        try {
                            const uri = data.getData().toString()
                            console.log('[选择] Intent成功, uri=', uri)

                            let fileName = 'audio'
                            if (uri.startsWith('content://')) {
                                try {
                                    const cursor = plus.android.runtimeMainActivity()
                                        .getContentResolver()
                                        .query(
                                            plus.android.importClass('android.net.Uri').parse(uri),
                                            null, null, null, null
                                        )
                                    if (cursor && cursor.moveToFirst()) {
                                        const nameIdx = cursor.getColumnIndex('_display_name')
                                        if (nameIdx >= 0) fileName = cursor.getString(nameIdx)
                                        cursor.close()
                                    }
                                } catch (e) {
                                    console.warn('[选择] 获取文件名失败', e)
                                    fileName = uri.split('/').pop() || 'audio'
                                }
                                const localPath = await copyUriToSandbox(uri, fileName)
                                audioPath.value = localPath
                            } else {
                                audioPath.value = uri
                                fileName = uri.split('/').pop() || 'audio'
                            }

                            audioName.value = fileName
                            // 持久化保存
                            saveAudioToStorage(audioPath.value, fileName)
                            showModal('成功', '音乐已选择，可试听或设置闹钟')
                        } catch (e) {
                            console.error('[选择] 处理结果失败', e)
                            showModal('选择失败', '文件处理失败，请重试')
                        }
                    } else {
                        console.log('[选择] 用户取消或失败, resultCode=', resultCode)
                    }
                }
            }

            main.startActivityForResult(intent, 1001)
        } catch (e) {
            console.error('[选择] Intent启动失败', e)
            showModal(t ? t('alarmFailTitle') : '选择失败', t ? t('alarmFailMsg') : '请重试')
        }
        // #endif
    }

    async function selectMusic(t) {
        // #ifdef H5
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = 'audio/*'
        input.onchange = e => {
            const file = e.target.files[0]
            if (!file) return
            audioPath.value = URL.createObjectURL(file)
            audioName.value = file.name
            saveAudioToStorage(audioPath.value, file.name)
        }
        input.click()
        // #endif

        // #ifdef APP-PLUS
        try {
            const hasPermission = await requestStoragePermissions()
            if (!hasPermission) {
                showModal('权限不足', '请授予存储权限后重试')
                return
            }
            chooseAudioWithIntent(t)
        } catch (error) {
            console.error('[选择] 异常', error)
            showModal(t ? t('alarmFailTitle') : '选择失败', t ? t('alarmFailMsg') : '请重试')
        }
        // #endif
    }

    function previewMusic() {
        if (!audioPath.value) {
            showModal('提示', '请先选择音乐')
            return
        }
        isPreviewing.value ? stopAudio() : playAudio(false)
    }

    function initH5Audio() {
        // #ifdef H5
        globalAudio = new Audio()
        const unlock = () => {
            globalAudio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='
            globalAudio.play().then(() => {
                globalAudio.pause()
                globalAudio.currentTime = 0
            }).catch(() => {})
            document.removeEventListener('click', unlock)
        }
        document.addEventListener('click', unlock, { once: true })
        // #endif
    }

    function destroyAudio() {
        stopAudio()
        if (isH5 && globalAudio) {
            globalAudio.pause()
            globalAudio.src = ''
            globalAudio = null
        }
    }

    // 初始化时自动恢复
    restoreAudioFromStorage()

    return {
        audioPath,
        audioName,
        isPreviewing,
        selectMusic,
        playAudio,
        stopAudio,
        previewMusic,
        initH5Audio,
        destroyAudio
    }
}