<?php

namespace App\Providers;

use App\Models\User;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Behind a local proxy every client can share one IP, so the strict limit is per account and
        // IP. The wider IP limit still stops one client from trying many accounts.
        RateLimiter::for('login', fn (Request $request) => [
            Limit::perMinute(10)->by('login-account|'.sha1(User::normalizeEmail($request->string('email')->toString())).'|'.$request->ip()),
            Limit::perMinute(100)->by('login-ip|'.$request->ip()),
        ]);
    }
}
