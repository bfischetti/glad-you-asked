package com.gladyouasked.googletoken

import android.accounts.Account
import android.content.Context
import com.google.android.gms.auth.GoogleAuthException
import com.google.android.gms.auth.GoogleAuthUtil
import com.google.android.gms.auth.api.signin.GoogleSignIn
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Tokens for the account that is signed in, without ever opening a screen. The sign-in library's
 * own `getTokens` opens Google's when access was taken away, also in the middle of an automatic
 * backup. Messages never hold the account or a token.
 */
class GoogleTokenModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("GoogleToken")

    // Off the queue that all modules share: without an answer from Google this can block for long.
    AsyncFunction("getToken") Coroutine { scope: String ->
      withContext(Dispatchers.IO) { getToken(scope) }
    }

    AsyncFunction("clearToken") Coroutine { token: String ->
      withContext(Dispatchers.IO) { GoogleAuthUtil.clearToken(context, token) }
    }
  }

  private fun getToken(scope: String): String {
    val email = GoogleSignIn.getLastSignedInAccount(context)?.email
      ?: throw needsSignIn(null)
    try {
      return GoogleAuthUtil.getToken(context, Account(email, "com.google"), "oauth2:$scope")
    } catch (error: GoogleAuthException) {
      // Asking again won't help: the owner has to approve it, or the account is gone. This is where
      // a screen could be opened, with the intent of a UserRecoverableAuthException.
      throw needsSignIn(error)
    } catch (error: IOException) {
      throw CodedException("ERR_OFFLINE", "Google didn't answer", error)
    }
  }

  private fun needsSignIn(cause: Throwable?) =
    CodedException("ERR_NEEDS_SIGN_IN", "The owner has to sign in again", cause)
}
