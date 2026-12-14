/** @format */
/**
 * Created by Maatify.dev
 * User: Maatify.dev
 * Date: 2025-11-04
 * Time: 10:04 AM
 * https://www.Maatify.dev
 */

const RES_MSG = {
    successMsgEdit: "Data edited successfully",
    successMsg: "Data saved successfully",
    successSms: "Message sent successfully",
    wrongCap: "Please use 'I am not a robot'",
    successSubMsg: "Subscription successful",
    successImgMsg: "File uploaded successfully",
    suspendedAccount: "Account suspended",
    errorMsg: "There is an error. Please try again later or contact technical support",
    noDataUpdated: "No data to update",
    wrongPage: "Wrong page",
    makeSure1: "Make sure to write",
    makeSure2: "correctly",
    makeSure3: "Make sure to select",
    exist: "Already exists",
    notExist: "Does not exist",
    notAllowed: "Not allowed to use",
    notVerified: "Not Verified",
    inToUse: "In To Use",
    unexpected: "Unexpected to send",
    emailVerified: "Email already verified",
    selectImg: "Make sure to select an image for upload",
    imgSize: "File size should not exceed 10 megabytes",
    imgType: "File format must be (jpeg, png, gif, jpg, or pdf)",
    TooMany: "Too many pending OTP requests for this recipient",
    TooManyDevice: "Too many pending OTP requests for this device",
    waitTimeLeft: "Please wait $timeLeft seconds before retrying",
    expiredOTP: "Expired OTP code",
    invalidOTP: "Invalid/Incorrect OTP code",
    OTPNotFound: "Not Found OTP Code",
    codeExpired: "Code expired",
    wrongCredentials: "Incorrect Credentials",
    PendingAccount: "Approval Pending Account",
    phoneVerified: "Phone is Already Verified",
    insufficientBalance: "Insufficient Balance",
    captchaError: "Error In Captcha",
};

/**
 * Factory function version (no class)
 */

// ====== Alerts ======
/**
 * showAlert — the legacy kernel's one global alert. This file owns it.
 *
 * data_table.js carries the same body as `tableShowAlert` and installs it only
 * on a page that loads data_table.js without this file. It never replaces this
 * definition, so loading both files leaves this contract in place whatever the
 * order. Keep the two bodies identical: test/legacy-kernel-show-alert.test.js
 * fails when they drift.
 *
 *   showAlert(message)                      success
 *   showAlert(message, duration)            success
 *   showAlert(type, message[, duration])
 *
 * Which form a call is, decided by the number of arguments passed, in order:
 *   1. none or one          showAlert(message).
 *   2. three or more        showAlert(type, message, duration), whatever the
 *                           values: showAlert('notice', 42, 3000) shows "42"
 *                           as info for 3000 ms.
 *   3. two, first a type    showAlert(type, message).
 *   4. two, first not a type, second a number
 *                           showAlert(message, duration).
 *   5. two, first not a type, second null or undefined
 *                           showAlert(message); the second counts as omitted.
 *   6. any other two        showAlert(type, message) with an unknown type. A
 *                           string second argument is always the message, never
 *                           a duration: showAlert('Saved', '3000') shows "3000".
 *
 * type      's'|'success', 'w'|'warning', 'd'|'danger'|'error', 'i'|'info',
 *           matched exactly. An unknown type, or none, shows its message as
 *           info: the message is never dropped.
 * message   set with textContent, never parsed as markup; null and undefined
 *           show as an empty alert, anything else goes through String().
 * duration  milliseconds before the alert removes itself: a positive finite
 *           number, otherwise 5000.
 *
 * Returns the alert element.
 */
function showAlert(type, message, duration) {
    const kinds = {
        s: 'success', success: 'success',
        w: 'warning', warning: 'warning',
        d: 'danger', danger: 'danger', error: 'danger',
        i: 'info', info: 'info',
    };
    const colors = {
        success: 'bg-green-100 dark:bg-green-900/80 border-green-400 dark:border-green-800 text-green-700 dark:text-green-200',
        danger: 'bg-red-100 dark:bg-red-900/80 border-red-400 dark:border-red-800 text-red-700 dark:text-red-100',
        warning: 'bg-yellow-100 dark:bg-yellow-900/80 border-yellow-400 dark:border-yellow-800 text-yellow-700 dark:text-yellow-200',
        info: 'bg-blue-100 dark:bg-blue-900/80 border-blue-400 dark:border-blue-800 text-blue-700 dark:text-blue-200'
    };

    // Which form a call is: rules 1-6 of the showAlert docblock in callback_handler.js.
    const argc = arguments.length;
    let kind = typeof type === 'string' && Object.prototype.hasOwnProperty.call(kinds, type) ? kinds[type] : null;
    if (argc < 2 || (argc === 2 && kind === null && (message === null || message === undefined))) {
        // 1 and 5: showAlert(message)
        message = type;
        duration = undefined;
        kind = 'success';
    } else if (argc === 2 && kind === null && typeof message === 'number') {
        // 4: showAlert(message, duration)
        duration = message;
        message = type;
        kind = 'success';
    } else if (kind === null) {
        // 2 and 6: showAlert(type, message[, duration]) with an unknown type keeps the message.
        kind = 'info';
    }
    const delay = typeof duration === 'number' && Number.isFinite(duration) && duration > 0 ? duration : 5000;

    const el = document.createElement('div');
    el.className = `fixed top-6 left-10 min-w-[300px] z-[99999] ${colors[kind]} border px-4 py-3 rounded-lg shadow-lg max-w-md`;
    el.setAttribute('role', kind === 'danger' ? 'alert' : 'status');

    const alertRow = document.createElement('div');
    alertRow.className = 'flex items-center justify-between';

    const alertText = document.createElement('span');
    alertText.textContent = message === null || message === undefined ? '' : String(message);

    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'ml-4 text-lg';
    closeButton.setAttribute('aria-label', 'Close');
    closeButton.textContent = '\u00d7';
    closeButton.addEventListener('click', () => el.remove());

    alertRow.appendChild(alertText);
    alertRow.appendChild(closeButton);
    el.appendChild(alertRow);

    (document.body || document.documentElement).appendChild(el);
    setTimeout(() => el.remove(), delay);
    return el;
}

function createCallbackHandler(baseURL = "/api") {
    let isLoading = false;

    // ====== Progress Bar ======
    function updateProgressBar(width) {
        const bar = document.getElementById("myBar");
        const progressContainer = document.getElementById("myProgress");

        if (!bar || !progressContainer) return;

        if (width === 0) {
            progressContainer.style.display = "none";
            return;
        }

        progressContainer.style.display = "flex";
        bar.style.width = `${width}%`;
        progressContainer.querySelector('img').style.width = `${width / 3}%`;
    }

    function startProgress() {
        if (isLoading) return;
        isLoading = true;

        let width = 1;
        updateProgressBar(width);

        const id = setInterval(() => {
            width++;
            if (width >= 100) {
                clearInterval(id);
                isLoading = false;
                updateProgressBar(0);
            } else {
                updateProgressBar(width);
            }
        }, 10);
    }

    // ====== UI toggle ======
    function toggleElements(disabled) {
        document.querySelectorAll("a, button").forEach((item) => {
            if (disabled) {
                item.setAttribute("disabled", "disabled");
                item.style.pointerEvents = "none";
            } else {
                item.removeAttribute("disabled");
                item.style.pointerEvents = "auto";
            }
        });
    }

    // ====== Redirects ======
    function handleAuthRedirect(action, data) {
        switch (action) {
            case "Auth":
                window.location.href = "/index.php?page=auth";
                break;
            case "Login":
                window.location.href = "/project/index.php?page=login";
                break;
            case "AuthRegister":
                localStorage.setItem("code", data?.g_auth_code);
                localStorage.setItem("codeBase64", data?.g_auth_base64);
                window.location.href = "/index.php?page=auth-register";
                break;
            case "EmailConfirm":
                window.location.href = "/index.php?page=confirm-email";
                break;
            case "ChangePassword":
                window.location.href = "/index.php?page=change-password";
                break;
            default:
                window.location.href = "/project/index.php?page=login";
        }
    }

    // ====== Error handlers ======
    function showWrongError(description, info) {
        const message = RES_MSG[description]
            ? `${RES_MSG.makeSure1} ${RES_MSG[description]} ${RES_MSG.makeSure2}`
            : RES_MSG.errorMsg;
        showAlert("d", `${message} (${description})-(${info})`);
    }

    function showExistError(description, info) {
        showAlert("d", `${RES_MSG[description] || RES_MSG.exist} (${description})-(${info})`);
    }

    function showNotExistError(description, info) {
        showAlert("d", `${RES_MSG[description] || RES_MSG.errorMsg} ${RES_MSG.notExist} (${description})-(${info})`);
    }

    function showNotAllowedError(description, info) {
        showAlert("d", `${RES_MSG.notAllowed} ${RES_MSG[description] || ""} (${description})-(${info})`);
    }

    function showNotVerifiedError(description, info) {
        showAlert("d", `${RES_MSG[description] || ""} ${RES_MSG.notVerified} (${description})-(${info})`);
    }

    function showInToUseError(description, info) {
        showAlert("d", `${RES_MSG[description] || ""} ${RES_MSG.inToUse} (${description})-(${info})`);
    }

    function showUnexpectedError(description, info) {
        showAlert("d", `${RES_MSG.unexpected} ${RES_MSG[description] || ""} (${description})-(${info})`);
    }

    function handleErrorResponse(res, description, info) {
        const handlers = {
            1000: showWrongError,
            2000: showWrongError,
            3000: showExistError,
            4000: showWrongError,
            5000: showNotVerifiedError,
            6000: showNotExistError,
            7000: showNotAllowedError,
            8000: showInToUseError,
            9000: showUnexpectedError,
            40001: () => showAlert("w", `${RES_MSG.noDataUpdated} (${res}-${description})`),
            2025: () => showAlert("d", `${RES_MSG.wrongCredentials} (${res}-${description})`),
            405000: () => handleAuthRedirect(description, info),
        };

        if (handlers[res]) handlers[res](description, info);
        else showAlert("d", `${RES_MSG.errorMsg} (${res}-${description})`);
    }

    function handleApiError(error) {
        const status = error?.status || error?.response?.status;
        if (!status) {
            showAlert("d", `${RES_MSG.errorMsg} (Unknown)`);
            return;
        }

        switch (status) {
            case 400:
                handleErrorResponse(
                    error.response?.data?.response,
                    error.response?.data?.var,
                    error.response?.data?.more_info
                );
                break;
            case 403:
                window.location.href = "/home";
                break;
            case 419:
            case 498:
                window.location.href = "/index.php?page=login";
                break;
            default:
                showAlert("d", `${RES_MSG.errorMsg} (${status})`);
        }
    }

    // ====== Main API Call ======
    async function callback(callBackMethod = "", params = {}) {
        startProgress();
        toggleElements(true);
function getAuthToken() {
        return '';
    }
        try {
            console.log(baseURL+"/"+callBackMethod)
            // const res = await axios.post(`${baseURL}/${callBackMethod}`, params, { withCredentials: true })
            const res = await fetch(`${baseURL}/${callBackMethod}`, {
                method: "POST",
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': getAuthToken()
                },
               
                credentials: "include",
                body: JSON.stringify(params),
            });

            const data = await res.json();
            console.log("API Response:", data);

            // ✅ LEGACY SUPPORT BRIDGE
            // If response matches expected legacy format, proceed as usual
            if (data.data && typeof data.data.response !== 'undefined') {
                const { response: value, action, more_info } = data.data;

                if (value === 200) {
                    return data;
                } else if (value === 405000) {
                    handleAuthRedirect(action, more_info);
                    return data;
                } else {
                    handleErrorResponse(value, more_info, value);
                    return data;
                }
            }

            // ✅ UNIFIED FORMAT BRIDGE
            // If response is new unified format, try to map it or alert safely
            if (window.ErrorNormalizer) {
                const normalized = window.ErrorNormalizer.normalize(data);

                // If it's a success response (no error), create a fake legacy success structure
                if (!normalized.message && data.success) {
                    return { data: { response: 200, success: true }, ...data };
                }

                // If error, show alert using the normalized message
                console.warn('⚠️ Legacy Handler received Unified Error. Bridging...');
                showAlert("d", normalized.message || "An error occurred");
                return data;
            }

            // Fallback for unknown structure
            console.error('❌ Unknown response format in legacy handler:', data);
            showAlert("d", "Unexpected server response");
            return data;

        } catch (err) {
            handleApiError(err);
        } finally {
            toggleElements(false);
        }
    }

    return {
        callback,
        showAlert,
        handleAuthRedirect,
    };
}

// ====== Example usage ======
/*
const handler = createCallbackHandler("https://api.example.com");

document.getElementById("sendBtn").addEventListener("click", () => {
    handler.callback("login", { username: "user", password: "pass" });
});
*/
